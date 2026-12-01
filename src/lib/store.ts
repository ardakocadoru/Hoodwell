import { create } from 'zustand';
import { backend } from './backend';
import type { ErrorKey } from './i18n';
import { isStaff } from './permissions';
import { AppError, type Outage, type Problem, type Profile, type Resolution } from './types';

type SessionState = {
  status: 'restoring' | 'signedOut' | 'signedIn';
  profile: Profile | null;
  restore: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const useSession = create<SessionState>((set) => ({
  status: 'restoring',
  profile: null,
  async restore() {
    const profile = await backend.restoreSession().catch(() => null);
    set({ profile, status: profile ? 'signedIn' : 'signedOut' });
  },
  async signIn(email, password) {
    const profile = await backend.signIn(email, password);
    set({ profile, status: 'signedIn' });
  },
  async signOut() {
    await backend.signOut();
    useData.getState().clear();
    set({ profile: null, status: 'signedOut' });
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

export const useData = create<DataState>((set) => ({
  problems: [],
  outages: [],
  resolutions: [],
  problemsLoaded: false,
  outagesLoaded: false,
  error: null,
  async refreshProblems() {
    try {
      const problems = await backend.listProblems();
      set({ problems, problemsLoaded: true, error: null });
    } catch (e) {
      set({ error: message(e), problemsLoaded: true });
    }
  },
  async refreshOutages() {
    try {
      const outages = await backend.listOutages();
      set({ outages, outagesLoaded: true, error: null });
    } catch (e) {
      set({ error: message(e), outagesLoaded: true });
    }
  },
  async refreshResolutions() {
    const profile = useSession.getState().profile;
    if (!isStaff(profile)) return;
    try {
      const resolutions = await backend.listResolutions();
      set({ resolutions });
    } catch (e) {
      set({ error: message(e) });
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
