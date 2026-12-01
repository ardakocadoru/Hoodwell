import type { NeighbourhoodId } from './neighbourhoods';
import type { Profile, StaffRole } from './types';

// Arayüz ve yerel demo arka ucu bu kuralları kullanır; Supabase tarafında aynı kurallar RLS ile uygulanır.

export function hasRole(profile: Profile | null, role: StaffRole, neighbourhoodId?: NeighbourhoodId) {
  if (!profile) return false;
  return profile.grants.some((g) => g.role === role && (!neighbourhoodId || g.neighbourhoodId === neighbourhoodId));
}

export function scopeOf(profile: Profile | null, role: StaffRole): NeighbourhoodId[] {
  if (!profile) return [];
  return profile.grants.filter((g) => g.role === role).map((g) => g.neighbourhoodId);
}

export const isStaff = (profile: Profile | null) => !!profile && profile.grants.length > 0;

export const canManageProblem = (profile: Profile | null, neighbourhoodId: NeighbourhoodId) =>
  hasRole(profile, 'problem_manager', neighbourhoodId);

export const canManageOutage = (profile: Profile | null, neighbourhoodId: NeighbourhoodId) =>
  hasRole(profile, 'outage_manager', neighbourhoodId);

export const canReviewProblem = (profile: Profile | null, neighbourhoodId: NeighbourhoodId) =>
  hasRole(profile, 'problem_reviewer', neighbourhoodId);

/** Onay kuyruğunu görebilenler: ilgili mahallenin problem yöneticisi ya da kontrol yetkilisi. */
export const isProblemStaff = (profile: Profile | null, neighbourhoodId: NeighbourhoodId) =>
  canManageProblem(profile, neighbourhoodId) || canReviewProblem(profile, neighbourhoodId);
