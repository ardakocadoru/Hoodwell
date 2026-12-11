import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type DemoAccount } from '../demoAccounts';
import { firstName } from '../format';
import { assignDuplicates } from '../duplicates';
import { distanceMeters, getNeighbourhood, neighbourhoodAt } from '../neighbourhoods';
import { areaInside, type LngLat, type OutageArea } from '../outageArea';
import { canManageOutage, canManageProblem, canReviewProblem, isProblemStaff } from '../permissions';
import { PHOTO_RULES } from '../photos';
import { SEED_OUTAGES, SEED_PROBLEMS } from '../seedData';
import {
  AppError,
  type NewProblem,
  type Outage,
  type OutageInput,
  type Photo,
  type Problem,
  type ProblemUpdate,
  type Profile,
  type Resolution,
} from '../types';
import { uid } from '../uid';
import type { Backend, ChangeTopic, ProblemSyncOperation } from './types';

// Cihaz üzerinde kalıcı demo arka ucu. Supabase yapılandırılmadığında devreye girer;
// yetki kuralları Supabase RLS ve RPC'leriyle aynı anlamda burada da veri katmanında uygulanır.

const DB_KEY = 'hoodwell.local.db.v1';
const SESSION_KEY = 'hoodwell.local.session.v1';

// Kayıtta kimin bildirdiği tutulur ama Supabase'deki gibi istemciye yalnızca "mine" olarak çıkar.
// Mükerrer grubu saklanmaz; Supabase'de sunucunun yaptığı gibi her okumada kuraldan hesaplanır.
type StoredProblem = Omit<Problem, 'mine' | 'duplicateOf'> & {
  createdBy: string;
  cancelledAt?: string | null;
  /** Yetkilinin gruptan ayırdığı kayıt bir daha otomatik gruplanmaz (sunucuda duplicate_locked). */
  separated?: boolean;
};
type StoredResolution = Omit<Resolution, 'submittedByMe'> & { submittedBy: string };
type StoredPhoto = { id: string; path: string; createdAt: string };

function syncKey(userId: string, operation?: ProblemSyncOperation): string | undefined {
  if (!operation) return;
  if (userId !== operation.userId) throw new AppError('sessionExpired', 'auth');
  return `${userId}:${operation.id}`;
}

type Db = {
  problems: StoredProblem[];
  updates: Record<string, ProblemUpdate[]>;
  outages: (Outage & { createdBy: string })[];
  resolutions: StoredResolution[];
  /** Yerelde dosya yolu yerine cihazdaki işlenmiş görüntünün adresi tutulur. */
  photos: Record<string, StoredPhoto[]>;
  problemSyncReceipts?: Record<string, string>;
};

const present = (
  { createdBy, cancelledAt: _, separated: __, ...p }: StoredProblem,
  viewer: string,
  duplicates: Map<string, string | null>,
): Problem => ({
  ...p,
  resolutionPhotoPath: p.resolutionPhotoPath ?? null,
  duplicateOf: duplicates.get(p.id) ?? null,
  mine: createdBy === viewer,
});

const presentResolution = ({ submittedBy, ...r }: StoredResolution, viewer: string): Resolution => ({
  ...r,
  submittedByMe: submittedBy === viewer,
});

const presentOutage = ({ createdBy: _, ...o }: Outage & { createdBy: string }): Outage => ({
  ...o,
  closedAt: o.closedAt ?? null,
  area: o.area ?? null,
});

/** Demo için mahallenin sahil (doğu) yarısı: sınırı merkezden geçen boylamla kırpıp biraz içeri çeker. */
function eastHalf(id: Outage['neighbourhoodId']): OutageArea | null {
  const n = getNeighbourhood(id);
  const cut = n.center[0];
  const ring = n.boundary.slice(0, -1) as LngLat[];
  const out: LngLat[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const aIn = a[0] >= cut;
    const bIn = b[0] >= cut;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (cut - a[0]) / (b[0] - a[0]);
      out.push([cut, a[1] + t * (b[1] - a[1])]);
    }
  }
  if (out.length < 3) return null;
  const cx = out.reduce((s, p) => s + p[0], 0) / out.length;
  const cy = out.reduce((s, p) => s + p[1], 0) / out.length;
  const shrunk = out.map(([x, y]) => [cx + (x - cx) * 0.86, cy + (y - cy) * 0.86] as LngLat);
  const area: OutageArea = { type: 'MultiPolygon', coordinates: [[[...shrunk, shrunk[0]!]]] };
  return areaInside(area, n.boundary as LngLat[]) ? area : null;
}

// Yerel demoda fotoğraflar uygulamanın belge klasöründe tutulur. Kayıtta göreli yol saklanır;
// iOS uygulama klasörünün yolu güncellemelerde değiştiği için mutlak adres kalıcı değildir.
const LOCAL_PHOTO_DIR = 'hoodwell-local-photos';

function keepPhoto(uri: string): string {
  const source = new File(uri);
  if (!source.exists) throw new AppError('photoMissing', 'not_found');
  if ((source.size ?? 0) > PHOTO_RULES.maxBytes) throw new AppError('photoTooLarge', 'validation');
  const dir = new Directory(Paths.document, LOCAL_PHOTO_DIR);
  dir.create({ intermediates: true, idempotent: true });
  const name = `${uid()}.jpg`;
  source.copySync(new File(dir, name));
  return `${LOCAL_PHOTO_DIR}/${name}`;
}

const localPhotoUrl = (path: string) => (/^[a-z]+:/.test(path) ? path : new File(Paths.document, path).uri);

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const label = (prefix: string, profile: Profile) => `${prefix} · ${firstName(profile.fullName)}`;
const clean = (s: string | null | undefined) => s?.trim() || null;

function seedDb(): Db {
  const db: Db = { problems: [], updates: {}, outages: [], resolutions: [], photos: {} };
  const manager = DEMO_ACCOUNTS.find((a) => a.grants.some((g) => g.role === 'problem_manager'))!;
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
      resolutionPhotoPath: null,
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
    if (s.pendingResolution) {
      db.resolutions.push({
        id: uid(),
        problemId: id,
        neighbourhoodId: n.id,
        submittedBy: manager.id,
        submitterLabel: 'Problem Yönetimi · Selin',
        note: s.pendingResolution.note,
        photoPath: null,
        noPhotoReason: s.pendingResolution.noPhotoReason,
        status: 'pending',
        reviewerLabel: null,
        reviewNote: null,
        createdAt: hoursFromNow(-s.pendingResolution.hoursAgo),
        reviewedAt: null,
      });
    }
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
      closedAt: null,
      // Sunucudaki tohum verisi mahallenin tamamını kapsar; yerel demo çizilmiş bölgeyi de gösterir.
      area: o.neighbourhoodId === 'emirgan' ? eastHalf(o.neighbourhoodId) : null,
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
  identityTier: 'basic',
});

function validateOutage(input: OutageInput) {
  if (input.description.trim().length < 5) throw new AppError('outageDescShort', 'validation');
  if (input.area && !areaInside(input.area, getNeighbourhood(input.neighbourhoodId).boundary as LngLat[]))
    throw new AppError('outageAreaOutside', 'validation');
  if (input.endsAt && new Date(input.endsAt) <= new Date(input.startsAt))
    throw new AppError('endBeforeStart', 'validation');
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
    // Faz 2 öncesi kaydedilmiş yerel veride yeni alanlar yoktur.
    db.resolutions ??= [];
    db.photos ??= {};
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
    if (!session) throw new AppError('sessionExpired', 'auth');
    return session;
  }

  const visible = (d: Db) => d.problems.filter((p) => !p.cancelledAt);
  // Sunucudaki mükerrer tespitinin yerel karşılığı (35 m, 72 saat, kategori ya da metin benzerliği).
  const duplicatesOf = (d: Db) =>
    assignDuplicates(visible(d), new Set(d.problems.filter((p) => p.separated).map((p) => p.id)));

  function findProblem(d: Db, id: string) {
    const index = d.problems.findIndex((p) => p.id === id && !p.cancelledAt);
    const problem = d.problems[index];
    if (!problem) throw new AppError('notFound', 'not_found');
    return { index, problem };
  }

  function findOutage(d: Db, id: string, me: Profile) {
    const index = d.outages.findIndex((o) => o.id === id);
    const outage = d.outages[index];
    if (!outage) throw new AppError('outageNotFound', 'not_found');
    if (!canManageOutage(me, outage.neighbourhoodId)) throw new AppError('outageEditForbidden', 'forbidden');
    return { index, outage };
  }

  const hasPending = (d: Db, problemId: string) =>
    d.resolutions.some((r) => r.problemId === problemId && r.status === 'pending');

  // Sunucu gecikmesini taklit eder; arayüzdeki yükleme durumları gerçekçi kalsın.
  const latency = () => new Promise((r) => setTimeout(r, 180 + Math.random() * 220));

  return {
    kind: 'local',
    features: { outageArea: true },

    async restoreSession() {
      const id = await AsyncStorage.getItem(SESSION_KEY);
      const account = DEMO_ACCOUNTS.find((a) => a.id === id);
      session = account ? toProfile(account) : null;
      return session;
    },

    async signIn(email, password) {
      await latency();
      const account = DEMO_ACCOUNTS.find((a) => a.email === email.trim().toLocaleLowerCase('tr-TR'));
      if (!account || password !== DEMO_PASSWORD) throw new AppError('wrongCredentials', 'auth');
      session = toProfile(account);
      await AsyncStorage.setItem(SESSION_KEY, account.id);
      return session;
    },

    // Yerel demoda yalnızca hazır demo hesapları vardır.
    async signUp() {
      throw new AppError('signupDisabled', 'auth');
    },

    async signOut() {
      session = null;
      await AsyncStorage.removeItem(SESSION_KEY);
    },

    // Yerel oturum sunucuya bağlı değildir, kendiliğinden bitmez.
    onSessionLost: () => () => undefined,

    async listProblems() {
      const me = requireSession();
      const d = await load();
      // Kopyalar döner: arayüz durumu iç kayıtlarla aynı nesneyi paylaşmamalı (Supabase'teki gibi).
      const dups = duplicatesOf(d);
      return visible(d)
        .map((p) => present(p, me.id, dups))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listProblemUpdates(problemId) {
      requireSession();
      const d = await load();
      return (d.updates[problemId] ?? []).map((u) => ({ ...u }));
    },

    async createProblem(input: NewProblem, operation) {
      const me = requireSession();
      const key = syncKey(me.id, operation);
      await latency();
      if (input.description.trim().length < 10)
        throw new AppError('descTooShort', 'validation');
      const n = neighbourhoodAt(input.lng, input.lat);
      if (!n) throw new AppError('outOfArea', 'validation');
      const d = await load();
      const previous = key && d.problemSyncReceipts?.[key];
      if (previous) {
        await persist();
        return present(findProblem(d, previous).problem, me.id, duplicatesOf(d));
      }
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
        resolutionPhotoPath: null,
      };
      d.problems.unshift({ ...problem });
      d.updates[problem.id] = [
        { id: uid(), status: 'open', note: null, actorLabel: 'Bildirim oluşturuldu', createdAt: now },
      ];
      if (key) (d.problemSyncReceipts ??= {})[key] = problem.id;
      await persist();
      emit('problems');
      return present(problem, me.id, duplicatesOf(d));
    },

    async updateProblemStatus(problemId, status, note, operation) {
      const me = requireSession();
      const key = syncKey(me.id, operation);
      await latency();
      const d = await load();
      const previous = key && d.problemSyncReceipts?.[key];
      if (previous) {
        await persist();
        return present(findProblem(d, previous).problem, me.id, duplicatesOf(d));
      }
      const { index, problem } = findProblem(d, problemId);
      if (!canManageProblem(me, problem.neighbourhoodId))
        throw new AppError('manageForbidden', 'forbidden');
      if (problem.status === 'resolved') throw new AppError('resolvedLocked', 'validation');
      if (status === problem.status) throw new AppError('invalidTransition', 'validation');
      if (status === 'open' && hasPending(d, problemId)) throw new AppError('pendingExists', 'validation');

      const cleanNote = clean(note);
      const now = new Date().toISOString();
      const actor = label('Problem Yönetimi', me);
      const updated: StoredProblem = {
        ...problem,
        status,
        response: cleanNote ?? problem.response,
        responderLabel: cleanNote ? actor : problem.responderLabel,
        updatedAt: now,
      };
      d.problems[index] = updated;
      (d.updates[problemId] ??= []).push({ id: uid(), status, note: cleanNote, actorLabel: actor, createdAt: now });
      if (key) (d.problemSyncReceipts ??= {})[key] = problemId;
      await persist();
      emit('problems');
      return present(updated, me.id, duplicatesOf(d));
    },

    async nearbyOpenProblems(lat, lng, radiusM) {
      requireSession();
      const d = await load();
      return visible(d)
        .filter((p) => p.status !== 'resolved' && distanceMeters([lng, lat], [p.lng, p.lat]) <= radiusM)
        .map((p) => ({ id: p.id, category: p.category, description: p.description, createdAt: p.createdAt }));
    },

    async splitDuplicate(problemId) {
      const me = requireSession();
      await latency();
      const d = await load();
      const { index, problem } = findProblem(d, problemId);
      if (!canManageProblem(me, problem.neighbourhoodId)) throw new AppError('manageForbidden', 'forbidden');
      if (!duplicatesOf(d).get(problemId)) throw new AppError('notGrouped', 'validation');
      const updated: StoredProblem = { ...problem, separated: true, updatedAt: new Date().toISOString() };
      d.problems[index] = updated;
      await persist();
      emit('problems');
      return present(updated, me.id, duplicatesOf(d));
    },

    async cancelProblem(problemId) {
      const me = requireSession();
      await latency();
      const d = await load();
      const { index, problem } = findProblem(d, problemId);
      if (problem.createdBy !== me.id) throw new AppError('cancelForbidden', 'forbidden');
      if (problem.status !== 'open') throw new AppError('cancelNotOpen', 'validation');
      const now = new Date().toISOString();
      d.problems[index] = { ...problem, cancelledAt: now, updatedAt: now };
      await persist();
      emit('problems');
    },

    async listProblemPhotos(problemId) {
      requireSession();
      const d = await load();
      findProblem(d, problemId);
      return (d.photos[problemId] ?? []).map((p): Photo => ({ ...p, url: localPhotoUrl(p.path) }));
    },

    async addProblemPhoto(problemId, image, operation) {
      const me = requireSession();
      syncKey(me.id, operation);
      await latency();
      const d = await load();
      const { problem } = findProblem(d, problemId);
      if (problem.createdBy !== me.id) throw new AppError('photoForbidden', 'forbidden');
      const list = (d.photos[problemId] ??= []);
      const previous = operation && list.find((photo) => photo.id === operation.id);
      if (previous) {
        await persist();
        return { ...previous, url: localPhotoUrl(previous.path) };
      }
      if (problem.status !== 'open') throw new AppError('photoForbidden', 'forbidden');
      if (list.length >= PHOTO_RULES.maxPerProblem) throw new AppError('photoLimit', 'validation');
      const photo: StoredPhoto = { id: operation?.id ?? uid(), path: keepPhoto(image.uri), createdAt: new Date().toISOString() };
      list.push(photo);
      await persist();
      emit('problems');
      return { ...photo, url: localPhotoUrl(photo.path) };
    },

    async listResolutions() {
      const me = requireSession();
      const d = await load();
      return d.resolutions
        .filter((r) => isProblemStaff(me, r.neighbourhoodId))
        .map((r) => presentResolution(r, me.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async submitResolution(input) {
      const me = requireSession();
      await latency();
      const d = await load();
      const { index, problem } = findProblem(d, input.problemId);
      if (!canManageProblem(me, problem.neighbourhoodId)) throw new AppError('manageForbidden', 'forbidden');
      if (problem.status === 'resolved') throw new AppError('resolvedLocked', 'validation');
      if (hasPending(d, problem.id)) throw new AppError('pendingExists', 'validation');
      const note = clean(input.note);
      if (!note || note.length < 5) throw new AppError('noteRequired', 'validation');
      const reason = input.photo ? null : clean(input.noPhotoReason);
      if (!input.photo && (!reason || reason.length < 5)) throw new AppError('evidenceRequired', 'validation');

      const photoPath = input.photo ? keepPhoto(input.photo.uri) : null;
      const now = new Date().toISOString();
      const actor = label('Problem Yönetimi', me);
      if (problem.status === 'open') {
        d.problems[index] = { ...problem, status: 'in_review', updatedAt: now };
        (d.updates[problem.id] ??= []).push({
          id: uid(),
          status: 'in_review',
          note: null,
          actorLabel: actor,
          createdAt: now,
        });
      }
      const resolution: StoredResolution = {
        id: uid(),
        problemId: problem.id,
        neighbourhoodId: problem.neighbourhoodId,
        submittedBy: me.id,
        submitterLabel: actor,
        note,
        photoPath,
        noPhotoReason: reason,
        status: 'pending',
        reviewerLabel: null,
        reviewNote: null,
        createdAt: now,
        reviewedAt: null,
      };
      d.resolutions.unshift(resolution);
      await persist();
      emit('resolutions');
      emit('problems');
      return presentResolution(resolution, me.id);
    },

    async reviewResolution(resolutionId, approve, note) {
      const me = requireSession();
      await latency();
      const d = await load();
      const rIndex = d.resolutions.findIndex((r) => r.id === resolutionId);
      const resolution = d.resolutions[rIndex];
      if (!resolution) throw new AppError('resolutionNotFound', 'not_found');
      if (!canReviewProblem(me, resolution.neighbourhoodId)) throw new AppError('reviewForbidden', 'forbidden');
      const pIndex = d.problems.findIndex((p) => p.id === resolution.problemId);
      const problem = d.problems[pIndex];
      if (!problem) throw new AppError('notFound', 'not_found');
      if (resolution.submittedBy === me.id || problem.createdBy === me.id)
        throw new AppError('selfReview', 'forbidden');
      if (resolution.status !== 'pending') throw new AppError('alreadyReviewed', 'validation');
      if (problem.cancelledAt || problem.status !== 'in_review') throw new AppError('invalidTransition', 'validation');
      const reviewNote = clean(note);
      if (!approve && (!reviewNote || reviewNote.length < 5))
        throw new AppError('rejectReasonRequired', 'validation');

      const now = new Date().toISOString();
      const reviewed: StoredResolution = {
        ...resolution,
        status: approve ? 'approved' : 'rejected',
        reviewerLabel: label('Kontrol', me),
        reviewNote,
        reviewedAt: now,
      };
      d.resolutions[rIndex] = reviewed;
      if (approve) {
        // Grubun başı onaylanınca henüz çözülmemiş üyeler de aynı çözümle kapanır (sunucudaki review_resolution gibi).
        const groups = duplicatesOf(d);
        const members =
          groups.get(problem.id) === null
            ? d.problems.filter((p) => groups.get(p.id) === problem.id && p.status !== 'resolved')
            : [];
        for (const target of [problem, ...members]) {
          const index = d.problems.findIndex((p) => p.id === target.id);
          d.problems[index] = {
            ...target,
            status: 'resolved',
            response: resolution.note,
            responderLabel: resolution.submitterLabel,
            resolutionPhotoPath: resolution.photoPath,
            resolvedAt: now,
            updatedAt: now,
          };
          (d.updates[target.id] ??= []).push({
            id: uid(),
            status: 'resolved',
            note: resolution.note,
            actorLabel: resolution.submitterLabel,
            createdAt: now,
          });
          if (target !== problem) {
            d.resolutions = d.resolutions.map((r) =>
              r.problemId === target.id && r.status === 'pending'
                ? {
                    ...r,
                    status: 'rejected',
                    reviewerLabel: label('Kontrol', me),
                    reviewNote: 'Grubun ilk bildirimi çözüldüğü için kapatıldı.',
                    reviewedAt: now,
                  }
                : r,
            );
          }
        }
      }
      await persist();
      emit('resolutions');
      if (approve) emit('problems');
      return presentResolution(reviewed, me.id);
    },

    async resolutionPhotoUrl(path) {
      requireSession();
      return localPhotoUrl(path);
    },

    async listOutages() {
      const me = requireSession();
      const d = await load();
      return d.outages
        .filter((o) => o.neighbourhoodId === me.neighbourhoodId || canManageOutage(me, o.neighbourhoodId))
        .map(presentOutage)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    },

    async createOutage(input) {
      const me = requireSession();
      await latency();
      if (!canManageOutage(me, input.neighbourhoodId))
        throw new AppError('outageForbidden', 'forbidden');
      validateOutage(input);
      const d = await load();
      const now = new Date().toISOString();
      const outage: Outage = {
        id: uid(),
        ...input,
        description: input.description.trim(),
        area: input.area ?? null,
        closedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      d.outages.unshift({ ...outage, createdBy: me.id });
      await persist();
      emit('outages');
      return outage;
    },

    async updateOutage(id, input) {
      const me = requireSession();
      await latency();
      const d = await load();
      const { index, outage } = findOutage(d, id, me);
      if (!canManageOutage(me, input.neighbourhoodId)) throw new AppError('outageEditForbidden', 'forbidden');
      validateOutage(input);
      const updated = {
        ...outage,
        ...input,
        description: input.description.trim(),
        area: input.area === undefined ? (outage.area ?? null) : input.area,
        updatedAt: new Date().toISOString(),
      };
      d.outages[index] = updated;
      await persist();
      emit('outages');
      return presentOutage(updated);
    },

    async closeOutage(id) {
      const me = requireSession();
      await latency();
      const d = await load();
      const { index, outage } = findOutage(d, id, me);
      if (outage.closedAt) throw new AppError('outageAlreadyClosed', 'validation');
      const now = new Date().toISOString();
      const updated = { ...outage, closedAt: now, updatedAt: now };
      d.outages[index] = updated;
      await persist();
      emit('outages');
      return presentOutage(updated);
    },

    async deleteOutage(id) {
      const me = requireSession();
      await latency();
      const d = await load();
      const { index } = findOutage(d, id, me);
      d.outages.splice(index, 1);
      await persist();
      emit('outages');
    },

    async listStaffRoles() {
      throw new AppError('adminRequired', 'forbidden');
    },

    async setStaffRole() {
      throw new AppError('adminRequired', 'forbidden');
    },

    // Yerel demoda yapay zekâ çağrısı yapılmaz; arayüz "kullanılamıyor" durumunu gösterir.
    async askMuhtar() {
      requireSession();
      return { status: 'unavailable', answer: '', sources: [], inquiryId: null };
    },

    // Yerel demoda sunucu olmadığı için push gönderilmez.
    async registerPushToken() {},
    async unregisterPushToken() {},

    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },

    async resetDemoData() {
      try {
        const dir = new Directory(Paths.document, LOCAL_PHOTO_DIR);
        if (dir.exists) dir.delete();
      } catch {
        // Silinemeyen demo fotoğrafları yeni veriyi etkilemez.
      }
      db = seedDb();
      await persist();
      emit('problems');
      emit('outages');
      emit('resolutions');
    },
  };
}
