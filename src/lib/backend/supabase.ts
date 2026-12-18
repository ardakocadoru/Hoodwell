import { createClient, isAuthRetryableFetchError, type PostgrestError } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { config } from '../config';
import { backendFetch } from './fetch';
import type { ErrorKey } from '../i18n';
import type { NeighbourhoodId } from '../neighbourhoods';
import { areaToEwkt, parseArea } from '../outageArea';
import { PHOTO_RULES } from '../photos';
import { secureStorage } from '../secureStorage';
import {
  AppError,
  type NearbyProblem,
  type Outage,
  type OutageInput,
  type MuhtarAnswer,
  type Photo,
  type PhotoBucket,
  type Problem,
  type ProblemUpdate,
  type ProcessedImage,
  type Profile,
  type Resolution,
  type SignUpInput,
  type StaffRole,
  type StaffRoleAssignment,
} from '../types';
import { uid } from '../uid';
import type { Backend, ProblemSyncOperation } from './types';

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
  resolution_photo_path: string | null;
  /** Sözleşme bölüm 11 (taslak). Sütun eklenene kadar gelmez. */
  duplicate_of?: string | null;
};

type OutageRow = {
  id: string;
  type: Outage['type'];
  neighbourhood_id: NeighbourhoodId;
  description: string;
  starts_at: string;
  ends_at: string | null;
  closed_at: string | null;
  /** Sözleşme bölüm 9 (taslak). GeoJSON MultiPolygon; sütun eklenene kadar gelmez. */
  area?: unknown;
  created_at: string;
  updated_at: string;
};

type ResolutionRow = {
  id: string;
  problem_id: string;
  neighbourhood_id: NeighbourhoodId;
  submitted_by: string;
  submitter_label: string;
  note: string;
  photo_path: string | null;
  no_photo_reason: string | null;
  status: Resolution['status'];
  reviewer_label: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
};

// created_by bilerek yok: sunucu bu sütunu istemciye hiç açmaz (anonimlik).
const PROBLEM_COLUMNS =
  'id, neighbourhood_id, category, description, lat, lng, status, response, responder_label, created_at, updated_at, resolved_at, resolution_photo_path';
const OUTAGE_COLUMNS = 'id, type, neighbourhood_id, description, starts_at, ends_at, closed_at, created_at, updated_at';
// Faz 2 taslak sütunları (docs/contracts.md bölüm 9 ve 11). Sunucuda henüz yoksa sorgu bunlarsız tekrarlanır;
// böylece uygulama, veritabanı değişikliği uygulanmadan önce de sonra da çalışır.
const PROBLEM_EXTRA_COLUMNS = 'duplicate_of';
const OUTAGE_EXTRA_COLUMNS = 'area';
const isMissingColumn = (e: PostgrestError) => e.code === '42703' || /column .* does not exist/i.test(e.message);

const RESOLUTION_COLUMNS =
  'id, problem_id, neighbourhood_id, submitted_by, submitter_label, note, photo_path, no_photo_reason, status, reviewer_label, review_note, created_at, reviewed_at';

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
  resolutionPhotoPath: r.resolution_photo_path ?? null,
  duplicateOf: r.duplicate_of ?? null,
});

const toOutage = (r: OutageRow): Outage => ({
  id: r.id,
  type: r.type,
  neighbourhoodId: r.neighbourhood_id,
  description: r.description,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  closedAt: r.closed_at ?? null,
  area: parseArea(r.area),
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toResolution = (r: ResolutionRow, viewer: string): Resolution => ({
  id: r.id,
  problemId: r.problem_id,
  neighbourhoodId: r.neighbourhood_id,
  submittedByMe: r.submitted_by === viewer,
  submitterLabel: r.submitter_label,
  note: r.note,
  photoPath: r.photo_path,
  noPhotoReason: r.no_photo_reason,
  status: r.status,
  reviewerLabel: r.reviewer_label,
  reviewNote: r.review_note,
  createdAt: r.created_at,
  reviewedAt: r.reviewed_at,
});

const fromOutageInput = (i: OutageInput, areaSupported: boolean) => ({
  type: i.type,
  neighbourhood_id: i.neighbourhoodId,
  description: i.description.trim(),
  starts_at: i.startsAt,
  ends_at: i.endsAt,
  // Alan sütunu yoksa yalnızca "mahallenin tamamı" gönderilebilir; o durumda alan hiç yazılmaz.
  ...(i.area !== undefined && (areaSupported || i.area) ? { area: i.area ? areaToEwkt(i.area) : null } : {}),
});

// Veritabanı fonksiyonları Türkçe mesaj fırlatır; bunları dile bağımsız hata anahtarlarına çeviriyoruz.
const DB_MESSAGES: [RegExp, ErrorKey][] = [
  [/kesinti bölgesi|bölge .*sınır|ST_CoveredBy/i, 'outageAreaOutside'],
  [/hizmet bölgesinin dışında/, 'outOfArea'],
  [/çevre için kısa sürede/, 'areaRateLimited'],
  [/Kısa sürede çok fazla/, 'rateLimited'],
  [/yönetici yetkisi/, 'adminRequired'],
  [/e-postayla kayıtlı bir kullanıcı/, 'userNotFound'],
  [/yeniden açılamaz/, 'resolvedLocked'],
  [/Geçersiz durum/, 'invalidTransition'],
  [/çözüm açıklaması/, 'noteRequired'],
  [/Bildirim bulunamadı/, 'notFound'],
  [/yönetme yetkiniz/, 'manageForbidden'],
  [/ikinci yetkili onayıyla/, 'approvalRequired'],
  [/Onay bekleyen bir çözüm/, 'pendingExists'],
  [/fotoğraf eklenememe gerekçesi/, 'evidenceRequired'],
  [/Çözüm fotoğrafı bulunamadı|^Fotoğraf bulunamadı/, 'photoMissing'],
  [/Çözüm kaydı bulunamadı/, 'resolutionNotFound'],
  [/değerlendirme yetkiniz/, 'reviewForbidden'],
  [/değerlendiremezsiniz/, 'selfReview'],
  [/zaten değerlendirildi/, 'alreadyReviewed'],
  [/Ret için gerekçe/, 'rejectReasonRequired'],
  [/kendi bildiriminizi iptal/, 'cancelForbidden'],
  [/açık durumdaki bildirim iptal/, 'cancelNotOpen'],
  [/fotoğraf eklenemez/, 'photoForbidden'],
  [/en fazla 3 fotoğraf/, 'photoLimit'],
  [/Kesinti kaydı bulunamadı/, 'outageNotFound'],
  [/kesinti kaydını değiştirme yetkiniz/, 'outageEditForbidden'],
  [/zaten kapatılmış/, 'outageAlreadyClosed'],
  [/bir gruba bağlı değil/, 'notGrouped'],
];

// Bilinmeyen sunucu hataları iç ayrıntı sızdırmasın diye genelleştirilir.
function fail(error: PostgrestError | Error): never {
  const code = 'code' in error ? error.code : undefined;
  const known = DB_MESSAGES.find(([re]) => re.test(error.message));
  if (known) throw new AppError(known[1], code === '42501' ? 'forbidden' : 'validation');
  if (code === '42501' || /row-level security/i.test(error.message)) throw new AppError('forbidden', 'forbidden');
  if (code === '23514' || code === '23502' || code === '22P02' || code === '22023') throw new AppError('invalidInput', 'validation');
  if (code === 'P0002') throw new AppError('notFound', 'not_found');
  if (/network|fetch/i.test(error.message)) throw new AppError('network', 'network');
  if (__DEV__) console.warn('[supabase]', code, error.message);
  throw new AppError('unknown', 'unknown');
}

// Depolama hataları ayrı biçimde gelir (HTTP durum kodu ve İngilizce mesaj).
function failStorage(error: Error & { statusCode?: string | number }): never {
  const status = String(error.statusCode ?? '');
  if (status === '413' || /exceed|too large|size/i.test(error.message)) throw new AppError('photoTooLarge', 'validation');
  if (status === '415' || /mime/i.test(error.message)) throw new AppError('photoInvalid', 'validation');
  if (status === '403' || /row-level security|unauthorized/i.test(error.message))
    throw new AppError('photoForbidden', 'forbidden');
  if (/network|fetch/i.test(error.message)) throw new AppError('network', 'network');
  if (__DEV__) console.warn('[storage]', status, error.message);
  throw new AppError('photoUploadFailed', 'unknown');
}

export function createSupabaseBackend(): Backend {
  const client = createClient(config.supabaseUrl!, config.supabaseKey!, {
    auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    global: backendFetch ? { fetch: backendFetch } : undefined,
  });

  AppState.addEventListener('change', (state) => {
    if (state === 'active') client.auth.startAutoRefresh();
    else client.auth.stopAutoRefresh();
  });

  // Kullanıcının kendi bildirimleri; "senin bildirimin" işareti yalnızca bu kümeyle hesaplanır.
  let mine = new Set<string>();
  const profileKey = `hoodwell.profile.${config.supabaseUrl}`;

  // Kullanıcının kendi çıkışı "oturum bitti" sayılmaz.
  let signingOut = false;
  async function endSession() {
    signingOut = true;
    try {
      // Varsayılan kapsam (global) hesabı bütün cihazlardan düşürür.
      await client.auth.signOut({ scope: 'local' });
    } finally {
      signingOut = false;
    }
  }

  async function cachedProfile(): Promise<Profile | null> {
    return secureStorage.getItem(profileKey).then((raw) => raw ? JSON.parse(raw) as Profile : null).catch(() => null);
  }

  async function loadProfile(userId: string, email: string): Promise<Profile> {
    const [{ data: profile, error }, { data: roles, error: rolesError }] = await Promise.all([
      client.from('profiles').select('full_name, neighbourhood_id, identity_tier').eq('id', userId).single(),
      client.from('staff_roles').select('role, neighbourhood_id').eq('user_id', userId),
    ]);
    if (error?.code === 'PGRST116' || (!error && !profile)) throw new AppError('noProfile', 'auth');
    if (error) fail(error);
    if (rolesError) fail(rolesError);
    const result: Profile = {
      id: userId,
      email,
      fullName: profile.full_name,
      neighbourhoodId: profile.neighbourhood_id,
      identityTier: profile.identity_tier === 'verified' ? 'verified' : 'basic',
      grants: (roles ?? []).map((r: { role: StaffRole; neighbourhood_id: NeighbourhoodId }) => ({
        role: r.role,
        neighbourhoodId: r.neighbourhood_id,
      })),
    };
    await secureStorage.setItem(profileKey, JSON.stringify(result)).catch(() => undefined);
    return result;
  }

  async function upload(bucket: PhotoBucket, problemId: string, image: ProcessedImage, operationId?: string) {
    let body: ArrayBuffer;
    try {
      body = await (await fetch(image.uri)).arrayBuffer();
    } catch {
      throw new AppError('photoUploadFailed', 'unknown');
    }
    if (body.byteLength > PHOTO_RULES.maxBytes) throw new AppError('photoTooLarge', 'validation');
    const path = `${problemId}/${operationId ?? uid()}.jpg`;
    const { error } = await client.storage.from(bucket).upload(path, body, { contentType: 'image/jpeg', upsert: false });
    // A request can have uploaded the file before the connection dropped. The
    // attach RPC still verifies that the existing file belongs to this account.
    if (error && !(operationId && (/duplicate|already exists/i.test(error.message) || String(error.statusCode) === '409'))) {
      failStorage(error);
    }
    return path;
  }

  async function signedUrls(bucket: PhotoBucket, paths: string[]) {
    const { data, error } = await client.storage.from(bucket).createSignedUrls(paths, PHOTO_RULES.signedUrlSeconds);
    if (error) failStorage(error);
    return new Map(
      (data ?? []).flatMap((d) => (d.path && d.signedUrl && !d.error ? [[d.path, d.signedUrl] as const] : [])),
    );
  }

  async function currentUserId() {
    const { data, error } = await client.auth.getSession();
    if (isAuthRetryableFetchError(error)) throw new AppError('network', 'network');
    const id = data.session?.user.id;
    if (!id) throw new AppError('sessionExpired', 'auth');
    return id;
  }

  async function syncProblem(operation: ProblemSyncOperation, change: object): Promise<ProblemRow> {
    if (await currentUserId() !== operation.userId) throw new AppError('sessionExpired', 'auth');
    const { data, error } = await client.rpc('sync_problem_change', {
      p_user_id: operation.userId, p_operation_id: operation.id, p_change: change,
    });
    if (error) fail(error);
    return data as ProblemRow;
  }

  const extras = { problems: true, outages: true };

  return {
    kind: 'supabase',
    get features() {
      return { outageArea: extras.outages };
    },

    async restoreSession() {
      const { data, error } = await client.auth.getSession();
      const user = data.session?.user;
      if (!user) return isAuthRetryableFetchError(error) ? cachedProfile() : null;
      try {
        return await loadProfile(user.id, user.email ?? '');
      } catch (e) {
        const cached = e instanceof AppError && e.code === 'network' ? await cachedProfile() : null;
        return cached?.id === user.id ? cached : null;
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
        await endSession();
        throw e;
      }
    },

    async signUp(input: SignUpInput) {
      const { data, error } = await client.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        // Profil sunucuda bu bilgilerle oluşturulur (private.handle_new_user).
        options: { data: { full_name: input.fullName.trim(), neighbourhood_id: input.neighbourhoodId } },
      });
      if (error) {
        if (/not allowed|disabled/i.test(error.message)) throw new AppError('signupDisabled', 'auth');
        if (/already registered|already exists/i.test(error.message)) throw new AppError('emailTaken', 'validation');
        if (/password/i.test(error.message)) throw new AppError('weakPassword', 'validation');
        if (/network|fetch/i.test(error.message)) throw new AppError('network', 'network');
        throw new AppError('signInFailed', 'auth');
      }
      if (!data.session || !data.user) return null;
      return loadProfile(data.user.id, data.user.email ?? input.email);
    },

    async signOut() {
      await secureStorage.removeItem(profileKey);
      await endSession();
      mine.clear();
    },

    onSessionLost(listener) {
      const { data } = client.auth.onAuthStateChange((event) => {
        if (event !== 'SIGNED_OUT' || signingOut) return;
        mine.clear();
        void secureStorage.removeItem(profileKey).catch(() => undefined);
        listener();
      });
      return () => data.subscription.unsubscribe();
    },

    async listProblems() {
      const query = (columns: string) =>
        client.from('problems').select(columns).order('created_at', { ascending: false }).limit(500);
      let [{ data, error }, own] = await Promise.all([
        query(extras.problems ? `${PROBLEM_COLUMNS}, ${PROBLEM_EXTRA_COLUMNS}` : PROBLEM_COLUMNS),
        client.rpc('my_problem_ids'),
      ]);
      if (error && extras.problems && isMissingColumn(error)) {
        extras.problems = false;
        ({ data, error } = await query(PROBLEM_COLUMNS));
      }
      if (error) fail(error);
      if (own.error) fail(own.error);
      mine = new Set(own.data as string[]);
      return (data as unknown as ProblemRow[]).map((r) => toProblem(r, mine.has(r.id)));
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

    async createProblem(input, operation) {
      if (input.description.trim().length < 10)
        throw new AppError('descTooShort', 'validation');
      if (operation) {
        const row = await syncProblem(operation, { kind: 'create', ...input });
        mine.add(row.id);
        return toProblem(row, true);
      }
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

    async updateProblemStatus(problemId, status, note, operation) {
      if (operation) {
        const row = await syncProblem(operation, { kind: 'status', problemId, status, note });
        return toProblem(row, mine.has(row.id));
      }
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

    async splitDuplicate(problemId) {
      const { data, error } = await client.rpc('split_duplicate', { p_problem_id: problemId });
      if (error) fail(error);
      const row = data as ProblemRow;
      return toProblem(row, mine.has(row.id));
    },

    async cancelProblem(problemId) {
      const { error } = await client.rpc('cancel_problem', { p_problem_id: problemId });
      if (error) fail(error);
      mine.delete(problemId);
    },

    async listProblemPhotos(problemId) {
      const { data, error } = await client
        .from('problem_photos')
        .select('id, storage_path, created_at')
        .eq('problem_id', problemId)
        .order('created_at', { ascending: true });
      if (error) fail(error);
      const rows = (data ?? []) as { id: string; storage_path: string; created_at: string }[];
      if (!rows.length) return [];
      const urls = await signedUrls(
        'problem-evidence',
        rows.map((r) => r.storage_path),
      );
      return rows.flatMap((r): Photo[] => {
        const url = urls.get(r.storage_path);
        return url ? [{ id: r.id, path: r.storage_path, url, createdAt: r.created_at }] : [];
      });
    },

    async addProblemPhoto(problemId, image, operation) {
      type PhotoRow = { id: string; storage_path: string; created_at: string };
      let row: PhotoRow | null = null;
      if (operation) {
        if (await currentUserId() !== operation.userId) throw new AppError('sessionExpired', 'auth');
        const { data, error } = await client
          .from('problem_photos').select('id, storage_path, created_at')
          .eq('storage_path', `${problemId}/${operation.id}.jpg`).maybeSingle();
        if (error) fail(error);
        row = data;
      }
      if (!row) {
        const path = await upload('problem-evidence', problemId, image, operation?.id);
        const { data, error } = await client.rpc('attach_problem_photo', { p_problem_id: problemId, p_path: path });
        if (error) fail(error);
        row = data as PhotoRow;
      }
      const url = (await signedUrls('problem-evidence', [row.storage_path])).get(row.storage_path) ?? '';
      return { id: row.id, path: row.storage_path, url, createdAt: row.created_at };
    },

    async listResolutions() {
      const userId = await currentUserId();
      const { data, error } = await client
        .from('problem_resolutions')
        .select(RESOLUTION_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) fail(error);
      return (data as ResolutionRow[]).map((r) => toResolution(r, userId));
    },

    async submitResolution(input) {
      const userId = await currentUserId();
      // Fotoğraf önce yüklenir; sunucu dosyanın bu kullanıcıya ve bu bildirime ait olduğunu doğrular.
      const photoPath = input.photo ? await upload('resolution-evidence', input.problemId, input.photo) : null;
      const { data, error } = await client.rpc('submit_resolution', {
        p_problem_id: input.problemId,
        p_note: input.note,
        p_photo_path: photoPath,
        p_no_photo_reason: photoPath ? null : input.noPhotoReason,
      });
      if (error) fail(error);
      return toResolution(data as ResolutionRow, userId);
    },

    async reviewResolution(resolutionId, approve, note) {
      const userId = await currentUserId();
      const { data, error } = await client.rpc('review_resolution', {
        p_resolution_id: resolutionId,
        p_approve: approve,
        p_note: note,
      });
      if (error) fail(error);
      return toResolution(data as ResolutionRow, userId);
    },

    async resolutionPhotoUrl(path) {
      const url = (await signedUrls('resolution-evidence', [path])).get(path);
      if (!url) throw new AppError('photoMissing', 'not_found');
      return url;
    },

    async listOutages() {
      const query = (columns: string) =>
        client.from('outages').select(columns).order('starts_at', { ascending: false }).limit(100);
      let { data, error } = await query(extras.outages ? `${OUTAGE_COLUMNS}, ${OUTAGE_EXTRA_COLUMNS}` : OUTAGE_COLUMNS);
      if (error && extras.outages && isMissingColumn(error)) {
        extras.outages = false;
        ({ data, error } = await query(OUTAGE_COLUMNS));
      }
      if (error) fail(error);
      return (data as unknown as OutageRow[]).map(toOutage);
    },

    async createOutage(input) {
      const userId = await currentUserId();
      const { data, error } = await client
        .from('outages')
        .insert({ ...fromOutageInput(input, extras.outages), created_by: userId })
        .select(extras.outages ? `${OUTAGE_COLUMNS}, ${OUTAGE_EXTRA_COLUMNS}` : OUTAGE_COLUMNS)
        .single();
      if (error) fail(error);
      return toOutage(data as unknown as OutageRow);
    },

    async updateOutage(id, input) {
      const { data, error } = await client
        .from('outages')
        .update(fromOutageInput(input, extras.outages))
        .eq('id', id)
        .select(extras.outages ? `${OUTAGE_COLUMNS}, ${OUTAGE_EXTRA_COLUMNS}` : OUTAGE_COLUMNS)
        .single();
      if (error) {
        // RLS'e takılan güncelleme satır döndürmez (PGRST116); bunu yetki hatası olarak bildir.
        if (error.code === 'PGRST116') throw new AppError('outageEditForbidden', 'forbidden');
        fail(error);
      }
      return toOutage(data as unknown as OutageRow);
    },

    async closeOutage(id) {
      const { data, error } = await client.rpc('close_outage', { p_outage_id: id });
      if (error) fail(error);
      return toOutage(data as unknown as OutageRow);
    },

    async deleteOutage(id) {
      const { error } = await client.rpc('delete_outage', { p_outage_id: id });
      if (error) fail(error);
    },

    async askMuhtar(question, locale) {
      const { data, error } = await client.functions.invoke('muhtar', { body: { question, locale } });
      if (error) {
        // Saatlik sınır aşıldığında sunucu 429 ile "blocked" yanıtı döner; diğer hatalar genelleştirilir.
        const context = (error as { context?: Response }).context;
        if (context?.status === 429) return (await context.json()) as MuhtarAnswer;
        if (context?.status === 401) {
          // Oturum sunucuda kapatılmışsa getUser yerel kaydı da siler ve onSessionLost tetiklenir.
          await client.auth.getUser();
          throw new AppError('sessionExpired', 'auth');
        }
        if (/network|fetch/i.test(error.message)) throw new AppError('network', 'network');
        if (__DEV__) console.warn('[muhtar]', error.message);
        throw new AppError('unknown', 'unknown');
      }
      return data as MuhtarAnswer;
    },

    async registerPushToken(token, platform, locale) {
      const { error } = await client.rpc('register_push_token', { p_token: token, p_platform: platform, p_locale: locale });
      if (error) fail(error);
    },

    async unregisterPushToken(token) {
      const { error } = await client.rpc('unregister_push_token', { p_token: token });
      if (error) fail(error);
    },

    async listStaffRoles() {
      const { data, error } = await client.rpc('admin_list_staff');
      if (error) fail(error);
      const rows = data as { user_id: string; email: string; full_name: string | null; role: StaffRole; neighbourhood_id: NeighbourhoodId }[];
      return rows.map((row): StaffRoleAssignment => ({
        userId: row.user_id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        neighbourhoodId: row.neighbourhood_id,
      }));
    },

    async setStaffRole(input) {
      const { error } = await client.rpc('admin_set_staff_role', {
        p_email: input.email,
        p_role: input.role,
        p_neighbourhood: input.neighbourhoodId,
        p_grant: input.grant,
      });
      if (error) fail(error);
    },

    subscribe(onChange) {
      const channel = client
        .channel('hoodwell-live')
        // Her yeni bildirim ve durum değişikliği problem_updates'e satır ekler (tetikleyici + RPC).
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'problem_updates' }, () =>
          onChange('problems'),
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'outages' }, () => onChange('outages'))
        // Onay kuyruğu yalnızca personele gelir (RLS); sakinler bu olayları hiç almaz.
        .on('postgres_changes', { event: '*', schema: 'public', table: 'problem_resolutions' }, () =>
          onChange('resolutions'),
        )
        .subscribe();
      return () => {
        client.removeChannel(channel);
      };
    },
  };
}
