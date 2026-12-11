import { create } from 'zustand';
import { backend } from './backend';
import type { ErrorKey } from './i18n';
import { clearOfflineCache, readWithOfflineCache } from './offline-cache';
import { isStaff } from './permissions';
import { unregisterPushForSignOut } from './push';
import { AppError, type Outage, type Problem, type Profile, type Resolution } from './types';

type SessionState = {
  status: 'restoring' | 'signedOut' | 'signedIn';
  profile: Profile | null;
  /** Oturum kendiliğinden bitti; giriş ekranı nedenini gösterir. */
  expired: boolean;
  restore: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  sessionLost: () => void;
};

export const useSession = create<SessionState>((set, get) => ({
  status: 'restoring',
  profile: null,
  expired: false,
  async restore() {
    const profile = await backend.restoreSession().catch(() => null);
    set({ profile, status: profile ? 'signedIn' : 'signedOut' });
  },
  async signIn(email, password) {
    const profile = await backend.signIn(email, password);
    set({ profile, status: 'signedIn', expired: false });
  },
  async signOut() {
    const userId = get().profile?.id;
    if (userId) await unregisterPushForSignOut(userId);
    await backend.signOut();
    set({ profile: null, status: 'signedOut' });
    useData.getState().clear();
    if (userId) await clearOfflineCache(userId).catch(() => undefined);
  },
  sessionLost() {
    const { status, profile } = get();
    if (status !== 'signedIn') return;
    set({ profile: null, status: 'signedOut', expired: true });
    useData.getState().clear();
    // Gönderilmeyi bekleyen bildirimler silinmez; aynı hesapla girişte gönderilir.
    if (profile) void clearOfflineCache(profile.id).catch(() => undefined);
  },
}));

type DataState = {
  problems: Problem[];
  outages: Outage[];
  /** Yalnızca problem personeli için dolar (sunucu da RLS ile süzer). */
  resolutions: Resolution[];
  problemsLoaded: boolean;
  outagesLoaded: boolean;
  error: ErrorKey | null;
  refreshProblems: () => Promise<void>;
  refreshOutages: () => Promise<void>;
  refreshResolutions: () => Promise<void>;
  upsertProblem: (p: Problem) => void;
  removeProblem: (id: string) => void;
  upsertOutage: (o: Outage) => void;
  removeOutage: (id: string) => void;
  upsertResolution: (r: Resolution) => void;
  clear: () => void;
};

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];

const message = (e: unknown): ErrorKey => (e instanceof AppError ? e.key : 'loadFailed');
const activeUser = () => useSession.getState().profile?.id;

export const useData = create<DataState>((set) => ({
  problems: [],
  outages: [],
  resolutions: [],
  problemsLoaded: false,
  outagesLoaded: false,
  error: null,
  async refreshProblems() {
    const userId = activeUser();
    if (!userId) return;
    const isCurrent = () => userId === activeUser();
    try {
      const problems = await readWithOfflineCache(userId, 'problems', () => backend.listProblems(), isCurrent);
      if (isCurrent()) set({ problems, problemsLoaded: true, error: null });
    } catch (e) {
      if (isCurrent()) set({ error: message(e), problemsLoaded: true });
    }
  },
  async refreshOutages() {
    const userId = activeUser();
    if (!userId) return;
    const isCurrent = () => userId === activeUser();
    try {
      const outages = await readWithOfflineCache(userId, 'outages', () => backend.listOutages(), isCurrent);
      if (isCurrent()) set({ outages, outagesLoaded: true, error: null });
    } catch (e) {
      if (isCurrent()) set({ error: message(e), outagesLoaded: true });
    }
  },
  async refreshResolutions() {
    const profile = useSession.getState().profile;
    if (!isStaff(profile)) return;
    try {
      const resolutions = await backend.listResolutions();
      if (profile?.id === activeUser()) set({ resolutions });
    } catch (e) {
      if (profile?.id === activeUser()) set({ error: message(e) });
    }
  },
  upsertProblem(p) {
    set((s) => ({ problems: upsert(s.problems, p) }));
  },
  removeProblem(id) {
    set((s) => ({ problems: s.problems.filter((p) => p.id !== id) }));
  },
  upsertOutage(o) {
    set((s) => ({ outages: upsert(s.outages, o) }));
  },
  removeOutage(id) {
    set((s) => ({ outages: s.outages.filter((o) => o.id !== id) }));
  },
  upsertResolution(r) {
    set((s) => ({ resolutions: upsert(s.resolutions, r) }));
  },
  clear() {
    set({ problems: [], outages: [], resolutions: [], problemsLoaded: false, outagesLoaded: false, error: null });
  },
}));

/** Oturum açıkken verileri yükler ve canlı değişikliklere abone olur. */
export function startLiveData() {
  const { refreshProblems, refreshOutages, refreshResolutions } = useData.getState();
  refreshProblems();
  refreshOutages();
  refreshResolutions();
  return backend.subscribe((topic) => {
    if (topic === 'problems') refreshProblems();
    else if (topic === 'outages') refreshOutages();
    else refreshResolutions();
  });
}

type UiState = {
  /** Haritanın uçarak odaklanacağı yeni oluşturulmuş bildirim. */
  focusProblemId: string | null;
  freshIds: Set<string>;
  focusProblem: (id: string, fresh?: boolean) => void;
  consumeFocus: () => void;
};

export const useUi = create<UiState>((set) => ({
  focusProblemId: null,
  freshIds: new Set(),
  focusProblem(id, fresh = false) {
    set((s) => ({ focusProblemId: id, freshIds: fresh ? new Set(s.freshIds).add(id) : s.freshIds }));
  },
  consumeFocus() {
    set({ focusProblemId: null });
  },
}));
