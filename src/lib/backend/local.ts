import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type DemoAccount } from '../demoAccounts';
import { firstName } from '../format';
import { distanceMeters, neighbourhoodAt } from '../neighbourhoods';
import { canManageOutage, canManageProblem } from '../permissions';
import { SEED_OUTAGES, SEED_PROBLEMS } from '../seedData';
import {
  AppError,
  type NewProblem,
  type Outage,
  type OutageInput,
  type Problem,
  type ProblemStatus,
  type ProblemUpdate,
  type Profile,
} from '../types';
import type { Backend, ChangeTopic } from './types';

// Cihaz üzerinde kalıcı demo arka ucu. Supabase yapılandırılmadığında devreye girer;
// yetki kuralları Supabase RLS ile aynı anlamda burada da veri katmanında uygulanır.

const DB_KEY = 'hoodwell.local.db.v1';
const SESSION_KEY = 'hoodwell.local.session.v1';

// Kayıtta kimin bildirdiği tutulur ama Supabase'deki gibi istemciye yalnızca "mine" olarak çıkar.
type StoredProblem = Omit<Problem, 'mine'> & { createdBy: string };

type Db = {
  problems: StoredProblem[];
  updates: Record<string, ProblemUpdate[]>;
  outages: (Outage & { createdBy: string })[];
};

const uid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const present = ({ createdBy, ...p }: StoredProblem, viewer: string): Problem => ({ ...p, mine: createdBy === viewer });

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

function seedDb(): Db {
  const db: Db = { problems: [], updates: {}, outages: [] };
  for (const s of SEED_PROBLEMS) {
    const reporter = DEMO_ACCOUNTS.find((a) => a.email === s.reporter)!;
    const id = uid();
    const createdAt = hoursFromNow(-s.hoursAgo);
    const last = s.history.at(-1);
    const n = neighbourhoodAt(s.lng, s.lat);
    if (!n) continue;
    db.problems.push({
      id,
      createdBy: reporter.id,
      neighbourhoodId: n.id,
      category: s.category,
      description: s.description,
      lat: s.lat,
      lng: s.lng,
      status: last?.status ?? 'open',
      response: [...s.history].reverse().find((h) => h.note)?.note ?? null,
      responderLabel: last ? 'Problem Yönetimi · Selin' : null,
      createdAt,
      updatedAt: last ? hoursFromNow(-last.hoursAgo) : createdAt,
      resolvedAt: last?.status === 'resolved' ? hoursFromNow(-last.hoursAgo) : null,
    });
    db.updates[id] = [
      { id: uid(), status: 'open', note: null, actorLabel: 'Bildirim oluşturuldu', createdAt },
      ...s.history.map((h) => ({
        id: uid(),
        status: h.status,
        note: h.note,
        actorLabel: 'Problem Yönetimi · Selin',
        createdAt: hoursFromNow(-h.hoursAgo),
      })),
    ];
  }
  const outageManager = DEMO_ACCOUNTS.find((a) => a.grants.some((g) => g.role === 'outage_manager'))!;
  for (const o of SEED_OUTAGES) {
    const now = new Date().toISOString();
    db.outages.push({
      id: uid(),
      type: o.type,
      neighbourhoodId: o.neighbourhoodId,
      description: o.description,
      startsAt: hoursFromNow(o.startsInHours),
      endsAt: o.durationHours == null ? null : hoursFromNow(o.startsInHours + o.durationHours),
      createdAt: now,
      updatedAt: now,
      createdBy: outageManager.id,
    });
  }
  return db;
}

const toProfile = (a: DemoAccount): Profile => ({
  id: a.id,
  email: a.email,
  fullName: a.fullName,
  neighbourhoodId: a.neighbourhoodId,
  grants: a.grants,
});

function validateOutage(input: OutageInput) {
  if (input.description.trim().length < 5) throw new AppError('Kısa bir açıklama yazın.', 'validation');
  if (input.endsAt && new Date(input.endsAt) <= new Date(input.startsAt))
    throw new AppError('Bitiş zamanı başlangıçtan sonra olmalı.', 'validation');
}

export function createLocalBackend(): Backend {
  let db: Db | null = null;
  let session: Profile | null = null;
  const listeners = new Set<(t: ChangeTopic) => void>();

  async function load(): Promise<Db> {
    if (db) return db;
    try {
      const raw = await AsyncStorage.getItem(DB_KEY);
      db = raw ? (JSON.parse(raw) as Db) : seedDb();
    } catch {
      db = seedDb();
    }
    await persist();
    return db;
  }

  async function persist() {
    if (db) await AsyncStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function emit(topic: ChangeTopic) {
    listeners.forEach((l) => l(topic));
  }

  function requireSession(): Profile {
    if (!session) throw new AppError('Oturumunuz sona erdi, tekrar giriş yapın.', 'auth');
    return session;
  }

  // Sunucu gecikmesini taklit eder; arayüzdeki yükleme durumları gerçekçi kalsın.
  const latency = () => new Promise((r) => setTimeout(r, 180 + Math.random() * 220));

  return {
    kind: 'local',

    async restoreSession() {
      const id = await AsyncStorage.getItem(SESSION_KEY);
      const account = DEMO_ACCOUNTS.find((a) => a.id === id);
      session = account ? toProfile(account) : null;
      return session;
    },

    async signIn(email, password) {
      await latency();
      const account = DEMO_ACCOUNTS.find((a) => a.email === email.trim().toLocaleLowerCase('tr-TR'));
      if (!account || password !== DEMO_PASSWORD) throw new AppError('E-posta veya şifre hatalı.', 'auth');
      session = toProfile(account);
      await AsyncStorage.setItem(SESSION_KEY, account.id);
      return session;
    },

    async signOut() {
      session = null;
      await AsyncStorage.removeItem(SESSION_KEY);
    },

    async listProblems() {
      const me = requireSession();
      const d = await load();
      // Kopyalar döner: arayüz durumu iç kayıtlarla aynı nesneyi paylaşmamalı (Supabase'teki gibi).
      return d.problems.map((p) => present(p, me.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listProblemUpdates(problemId) {
      requireSession();
      const d = await load();
      return (d.updates[problemId] ?? []).map((u) => ({ ...u }));
    },

    async createProblem(input: NewProblem) {
      const me = requireSession();
      await latency();
      if (input.description.trim().length < 10)
        throw new AppError('Açıklama en az 10 karakter olmalı.', 'validation');
      const n = neighbourhoodAt(input.lng, input.lat);
      if (!n) throw new AppError('Seçilen konum hizmet bölgesinin dışında.', 'validation');
      const d = await load();
      const now = new Date().toISOString();
      const problem: StoredProblem = {
        id: uid(),
        createdBy: me.id,
        neighbourhoodId: n.id,
        category: input.category,
        description: input.description.trim(),
        lat: input.lat,
        lng: input.lng,
        status: 'open',
        response: null,
        responderLabel: null,
        createdAt: now,
        updatedAt: now,
        resolvedAt: null,
      };
      d.problems.unshift({ ...problem });
      d.updates[problem.id] = [
        { id: uid(), status: 'open', note: null, actorLabel: 'Bildirim oluşturuldu', createdAt: now },
      ];
      await persist();
      emit('problems');
      return present(problem, me.id);
    },

    async updateProblemStatus(problemId, status: ProblemStatus, note) {
      const me = requireSession();
      await latency();
      const d = await load();
      const index = d.problems.findIndex((p) => p.id === problemId);
      const problem = d.problems[index];
      if (!problem) throw new AppError('Bildirim bulunamadı.', 'not_found');
      if (!canManageProblem(me, problem.neighbourhoodId))
        throw new AppError('Bu bildirimi yönetme yetkiniz yok.', 'forbidden');
      if (problem.status === 'resolved') throw new AppError('Çözülmüş bildirim yeniden açılamaz.', 'validation');
      if (status === 'open' || status === problem.status) throw new AppError('Geçersiz durum geçişi.', 'validation');
      const cleanNote = note?.trim() || null;
      if (status === 'resolved' && !cleanNote)
        throw new AppError('Kapatmak için çözüm açıklaması gerekli.', 'validation');

      const now = new Date().toISOString();
      const label = `Problem Yönetimi · ${firstName(me.fullName)}`;
      const updated: StoredProblem = {
        ...problem,
        status,
        response: cleanNote ?? problem.response,
        responderLabel: label,
        updatedAt: now,
        resolvedAt: status === 'resolved' ? now : null,
      };
      d.problems[index] = updated;
      (d.updates[problemId] ??= []).push({ id: uid(), status, note: cleanNote, actorLabel: label, createdAt: now });
      await persist();
      emit('problems');
      return present(updated, me.id);
    },

    async nearbyOpenProblems(lat, lng, radiusM) {
      requireSession();
      const d = await load();
      return d.problems
        .filter((p) => p.status !== 'resolved' && distanceMeters([lng, lat], [p.lng, p.lat]) <= radiusM)
        .map((p) => ({ id: p.id, category: p.category, description: p.description, createdAt: p.createdAt }));
    },

    async listOutages() {
      const me = requireSession();
      const d = await load();
      return d.outages
        .filter((o) => o.neighbourhoodId === me.neighbourhoodId || canManageOutage(me, o.neighbourhoodId))
        .map(({ createdBy: _, ...o }) => o)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    },

    async createOutage(input) {
      const me = requireSession();
      await latency();
      if (!canManageOutage(me, input.neighbourhoodId))
        throw new AppError('Bu mahalle için kesinti girme yetkiniz yok.', 'forbidden');
      validateOutage(input);
      const d = await load();
      const now = new Date().toISOString();
      const outage = { id: uid(), ...input, description: input.description.trim(), createdAt: now, updatedAt: now };
      d.outages.unshift({ ...outage, createdBy: me.id });
      await persist();
      emit('outages');
      return outage;
    },

    async updateOutage(id, input) {
      const me = requireSession();
      await latency();
      const d = await load();
      const index = d.outages.findIndex((o) => o.id === id);
      const outage = d.outages[index];
      if (!outage) throw new AppError('Kesinti kaydı bulunamadı.', 'not_found');
      if (!canManageOutage(me, outage.neighbourhoodId) || !canManageOutage(me, input.neighbourhoodId))
        throw new AppError('Bu kesinti kaydını değiştirme yetkiniz yok.', 'forbidden');
      validateOutage(input);
      const updated = { ...outage, ...input, description: input.description.trim(), updatedAt: new Date().toISOString() };
      d.outages[index] = updated;
      await persist();
      emit('outages');
      const { createdBy: _, ...rest } = updated;
      return rest;
    },

    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },

    async resetDemoData() {
      db = seedDb();
      await persist();
      emit('problems');
      emit('outages');
    },
  };
}
