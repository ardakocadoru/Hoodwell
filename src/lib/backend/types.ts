import type {
  NearbyProblem,
  NewProblem,
  Outage,
  OutageInput,
  Problem,
  ProblemStatus,
  ProblemUpdate,
  Profile,
} from '../types';

export type ChangeTopic = 'problems' | 'outages';

export interface Backend {
  readonly kind: 'supabase' | 'local';

  restoreSession(): Promise<Profile | null>;
  signIn(email: string, password: string): Promise<Profile>;
  signOut(): Promise<void>;

  listProblems(): Promise<Problem[]>;
  listProblemUpdates(problemId: string): Promise<ProblemUpdate[]>;
  createProblem(input: NewProblem): Promise<Problem>;
  updateProblemStatus(problemId: string, status: ProblemStatus, note: string | null): Promise<Problem>;
  nearbyOpenProblems(lat: number, lng: number, radiusM: number): Promise<NearbyProblem[]>;

  /** Yalnızca kullanıcının görmeye yetkili olduğu kesintiler döner. */
  listOutages(): Promise<Outage[]>;
  createOutage(input: OutageInput): Promise<Outage>;
  updateOutage(id: string, input: OutageInput): Promise<Outage>;

  subscribe(onChange: (topic: ChangeTopic) => void): () => void;

  /** Yalnızca yerel demo: prova sonrası veriyi başlangıç durumuna döndürür. */
  resetDemoData?(): Promise<void>;
}
