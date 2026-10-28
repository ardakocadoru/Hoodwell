import { create } from 'zustand';
import { backend } from './backend';
import type { ErrorKey } from './i18n';
import { AppError, type Outage, type Problem, type Profile } from './types';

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
  problemsLoaded: boolean;
  outagesLoaded: boolean;
  error: ErrorKey | null;
  refreshProblems: () => Promise<void>;
  refreshOutages: () => Promise<void>;
  upsertProblem: (p: Problem) => void;
  clear: () => void;
};

const message = (e: unknown): ErrorKey => (e instanceof AppError ? e.key : 'loadFailed');

export const useData = create<DataState>((set) => ({
  problems: [],
  outages: [],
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
  upsertProblem(p) {
    set((s) => {
      const exists = s.problems.some((x) => x.id === p.id);
      return { problems: exists ? s.problems.map((x) => (x.id === p.id ? p : x)) : [p, ...s.problems] };
    });
  },
  clear() {
    set({ problems: [], outages: [], problemsLoaded: false, outagesLoaded: false, error: null });
  },
}));

/** Oturum açıkken verileri yükler ve canlı değişikliklere abone olur. */
export function startLiveData() {
  const { refreshProblems, refreshOutages } = useData.getState();
  refreshProblems();
  refreshOutages();
  return backend.subscribe((topic) => {
    if (topic === 'problems') refreshProblems();
    else refreshOutages();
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
