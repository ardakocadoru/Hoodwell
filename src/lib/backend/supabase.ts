import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { config } from '../config';
import type { ErrorKey } from '../i18n';
import type { NeighbourhoodId } from '../neighbourhoods';
import { secureStorage } from '../secureStorage';
import {
  AppError,
  type NearbyProblem,
  type Outage,
  type OutageInput,
  type Problem,
  type ProblemUpdate,
  type Profile,
  type StaffRole,
} from '../types';
import type { Backend } from './types';

type ProblemRow = {
  id: string;
  neighbourhood_id: NeighbourhoodId;
  category: Problem['category'];
  description: string;
  lat: number;
  lng: number;
  status: Problem['status'];
  response: string | null;
  responder_label: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
};

type OutageRow = {
  id: string;
  type: Outage['type'];
  neighbourhood_id: NeighbourhoodId;
  description: string;
  starts_at: string;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
};

// created_by bilerek yok: sunucu bu sütunu istemciye hiç açmaz (anonimlik).
const PROBLEM_COLUMNS =
  'id, neighbourhood_id, category, description, lat, lng, status, response, responder_label, created_at, updated_at, resolved_at';
const OUTAGE_COLUMNS = 'id, type, neighbourhood_id, description, starts_at, ends_at, created_at, updated_at';

const toProblem = (r: ProblemRow, mine: boolean): Problem => ({
  id: r.id,
  mine,
  neighbourhoodId: r.neighbourhood_id,
  category: r.category,
  description: r.description,
  lat: r.lat,
  lng: r.lng,
  status: r.status,
  response: r.response,
  responderLabel: r.responder_label,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  resolvedAt: r.resolved_at,
});

const toOutage = (r: OutageRow): Outage => ({
  id: r.id,
  type: r.type,
  neighbourhoodId: r.neighbourhood_id,
  description: r.description,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const fromOutageInput = (i: OutageInput) => ({
  type: i.type,
  neighbourhood_id: i.neighbourhoodId,
  description: i.description.trim(),
  starts_at: i.startsAt,
  ends_at: i.endsAt,
});

// Veritabanı fonksiyonları Türkçe mesaj fırlatır; bunları dile bağımsız hata anahtarlarına çeviriyoruz.
const DB_MESSAGES: [RegExp, ErrorKey][] = [
  [/hizmet bölgesinin dışında/, 'outOfArea'],
  [/Kısa sürede çok fazla/, 'rateLimited'],
  [/yeniden açılamaz/, 'resolvedLocked'],
  [/Geçersiz durum/, 'invalidTransition'],
  [/çözüm açıklaması/, 'noteRequired'],
  [/Bildirim bulunamadı/, 'notFound'],
  [/yönetme yetkiniz/, 'manageForbidden'],
];

// Bilinmeyen sunucu hataları iç ayrıntı sızdırmasın diye genelleştirilir.
function fail(error: PostgrestError | Error): never {
  const code = 'code' in error ? error.code : undefined;
  const known = DB_MESSAGES.find(([re]) => re.test(error.message));
  if (known) throw new AppError(known[1], code === '42501' ? 'forbidden' : 'validation');
  if (code === '42501' || /row-level security/i.test(error.message)) throw new AppError('forbidden', 'forbidden');
  if (code === '23514' || code === '22023') throw new AppError('invalidInput', 'validation');
  if (code === 'P0002') throw new AppError('notFound', 'not_found');
  if (/network|fetch/i.test(error.message)) throw new AppError('network', 'network');
  if (__DEV__) console.warn('[supabase]', code, error.message);
  throw new AppError('unknown', 'unknown');
}

export function createSupabaseBackend(): Backend {
  const client = createClient(config.supabaseUrl!, config.supabaseKey!, {
    auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });

  AppState.addEventListener('change', (state) => {
    if (state === 'active') client.auth.startAutoRefresh();
    else client.auth.stopAutoRefresh();
  });

  // Kullanıcının kendi bildirimleri; "senin bildirimin" işareti yalnızca bu kümeyle hesaplanır.
  let mine = new Set<string>();

  async function loadProfile(userId: string, email: string): Promise<Profile> {
    const [{ data: profile, error }, { data: roles, error: rolesError }] = await Promise.all([
      client.from('profiles').select('full_name, neighbourhood_id').eq('id', userId).single(),
      client.from('staff_roles').select('role, neighbourhood_id').eq('user_id', userId),
    ]);
    if (error || !profile) throw new AppError('noProfile', 'auth');
    if (rolesError) fail(rolesError);
    return {
      id: userId,
      email,
      fullName: profile.full_name,
      neighbourhoodId: profile.neighbourhood_id,
      grants: (roles ?? []).map((r: { role: StaffRole; neighbourhood_id: NeighbourhoodId }) => ({
        role: r.role,
        neighbourhoodId: r.neighbourhood_id,
      })),
    };
  }

  async function currentUserId() {
    const { data } = await client.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new AppError('sessionExpired', 'auth');
    return id;
  }

  return {
    kind: 'supabase',

    async restoreSession() {
      const { data } = await client.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      try {
        return await loadProfile(user.id, user.email ?? '');
      } catch {
        return null;
      }
    },

    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.user) {
        if (error && /network|fetch/i.test(error.message))
          throw new AppError('network', 'network');
        throw new AppError('wrongCredentials', 'auth');
      }
      try {
        return await loadProfile(data.user.id, data.user.email ?? email);
      } catch (e) {
        await client.auth.signOut();
        throw e;
      }
    },

    async signOut() {
      await client.auth.signOut();
    },

    async listProblems() {
      const [{ data, error }, own] = await Promise.all([
        client.from('problems').select(PROBLEM_COLUMNS).order('created_at', { ascending: false }).limit(500),
        client.rpc('my_problem_ids'),
      ]);
      if (error) fail(error);
      if (own.error) fail(own.error);
      mine = new Set(own.data as string[]);
      return (data as ProblemRow[]).map((r) => toProblem(r, mine.has(r.id)));
    },

    async listProblemUpdates(problemId) {
      const { data, error } = await client
        .from('problem_updates')
        .select('id, status, note, actor_label, created_at')
        .eq('problem_id', problemId)
        .order('created_at', { ascending: true });
      if (error) fail(error);
      return (data ?? []).map(
        (r): ProblemUpdate => ({
          id: r.id,
          status: r.status,
          note: r.note,
          actorLabel: r.actor_label,
          createdAt: r.created_at,
        }),
      );
    },

    async createProblem(input) {
      if (input.description.trim().length < 10)
        throw new AppError('descTooShort', 'validation');
      const userId = await currentUserId();
      const { data, error } = await client
        .from('problems')
        .insert({
          created_by: userId,
          category: input.category,
          description: input.description.trim(),
          lat: input.lat,
          lng: input.lng,
          // Gerçek mahalle sunucuda konumdan hesaplanır (problems_before_insert).
          neighbourhood_id: 'istinye',
        })
        .select(PROBLEM_COLUMNS)
        .single();
      if (error) fail(error);
      const row = data as ProblemRow;
      mine.add(row.id);
      return toProblem(row, true);
    },

    async updateProblemStatus(problemId, status, note) {
      const { data, error } = await client.rpc('update_problem_status', {
        p_problem_id: problemId,
        p_status: status,
        p_note: note,
      });
      if (error) fail(error);
      const row = data as ProblemRow;
      return toProblem(row, mine.has(row.id));
    },

    async nearbyOpenProblems(lat, lng, radiusM): Promise<NearbyProblem[]> {
      const { data, error } = await client.rpc('nearby_open_problems', {
        p_lat: lat,
        p_lng: lng,
        p_radius_m: radiusM,
      });
      if (error) fail(error);
      return (data as { id: string; category: Problem['category']; description: string; created_at: string }[]).map(
        (r) => ({ id: r.id, category: r.category, description: r.description, createdAt: r.created_at }),
      );
    },

    async listOutages() {
      const { data, error } = await client
        .from('outages')
        .select(OUTAGE_COLUMNS)
        .order('starts_at', { ascending: false })
        .limit(100);
      if (error) fail(error);
      return (data as OutageRow[]).map(toOutage);
    },

    async createOutage(input) {
      const userId = await currentUserId();
      const { data, error } = await client
        .from('outages')
        .insert({ ...fromOutageInput(input), created_by: userId })
        .select(OUTAGE_COLUMNS)
        .single();
      if (error) fail(error);
      return toOutage(data as OutageRow);
    },

    async updateOutage(id, input) {
      const { data, error } = await client
        .from('outages')
        .update(fromOutageInput(input))
        .eq('id', id)
        .select(OUTAGE_COLUMNS)
        .single();
      if (error) {
        // RLS'e takılan güncelleme satır döndürmez (PGRST116); bunu yetki hatası olarak bildir.
        if (error.code === 'PGRST116') throw new AppError('outageEditForbidden', 'forbidden');
        fail(error);
      }
      return toOutage(data as OutageRow);
    },

    subscribe(onChange) {
      const channel = client
        .channel('hoodwell-live')
        // Her yeni bildirim ve durum değişikliği problem_updates'e satır ekler (tetikleyici + RPC).
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'problem_updates' }, () =>
          onChange('problems'),
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'outages' }, () => onChange('outages'))
        .subscribe();
      return () => {
        client.removeChannel(channel);
      };
    },
  };
}
