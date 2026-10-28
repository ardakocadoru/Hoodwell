import type { ErrorKey } from './i18n/tr';
import type { NeighbourhoodId } from './neighbourhoods.data';

export type ProblemStatus = 'open' | 'in_review' | 'resolved';
export type ProblemCategory =
  | 'road'
  | 'lighting'
  | 'waste'
  | 'water'
  | 'park'
  | 'traffic'
  | 'noise'
  | 'other';
export type OutageType = 'water' | 'power';
export type StaffRole = 'outage_manager' | 'problem_manager';

export type StaffGrant = { role: StaffRole; neighbourhoodId: NeighbourhoodId };

export type Profile = {
  id: string;
  fullName: string;
  email: string;
  neighbourhoodId: NeighbourhoodId;
  grants: StaffGrant[];
};

export type ProblemUpdate = {
  id: string;
  status: ProblemStatus;
  note: string | null;
  actorLabel: string;
  createdAt: string;
};

export type Problem = {
  id: string;
  /** Oturumdaki kullanıcının bildirimi mi. Bildirimi kimin yaptığı istemciye hiç gönderilmez. */
  mine: boolean;
  neighbourhoodId: NeighbourhoodId;
  category: ProblemCategory;
  description: string;
  lat: number;
  lng: number;
  status: ProblemStatus;
  response: string | null;
  responderLabel: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};

export type NearbyProblem = Pick<Problem, 'id' | 'category' | 'description' | 'createdAt'>;

export type Outage = {
  id: string;
  type: OutageType;
  neighbourhoodId: NeighbourhoodId;
  description: string;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NewProblem = {
  category: ProblemCategory;
  description: string;
  lat: number;
  lng: number;
};

export type OutageInput = {
  type: OutageType;
  neighbourhoodId: NeighbourhoodId;
  description: string;
  startsAt: string;
  endsAt: string | null;
};

/** Kullanıcıya gösterilebilir hata. Metni, ekranda kullanıcının diline göre `key` ile çözülür. */
export class AppError extends Error {
  constructor(
    readonly key: ErrorKey,
    readonly code: 'auth' | 'forbidden' | 'validation' | 'not_found' | 'network' | 'unknown' = 'unknown',
  ) {
    super(key);
  }
}
