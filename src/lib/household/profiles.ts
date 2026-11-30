/**
 * Household profiles.
 *
 * The app is shared by a small household (by default two people). Each person
 * gets a stable profile id (`p1`, `p2`, ...) and a display name taken from the
 * `HOUSEHOLD_MEMBERS` environment variable, e.g. `HOUSEHOLD_MEMBERS="Anna,Max"`.
 *
 * Personal data (food diary, goals, weight, pinned foods) is stored per profile.
 * Custom foods, scanned products and recipes are shared by the whole household.
 */

import type { SyncTableName } from '@/types/nutrition';

export interface HouseholdProfile {
  id: string;
  name: string;
}

export const DEFAULT_PROFILE_ID = 'p1';
export const MAX_HOUSEHOLD_MEMBERS = 6;
export const PROFILE_HEADER = 'x-household-profile';

/** Scope value used on the server for rows every household member shares. */
export const SHARED_SCOPE = '';

export const PERSONAL_TABLES: ReadonlySet<SyncTableName> = new Set<SyncTableName>([
  'foodLogs',
  'userGoals',
  'weightLogs',
  'pinnedFoods',
  'bodyMeasurements',
]);

export const SHARED_TABLES: ReadonlySet<SyncTableName> = new Set<SyncTableName>([
  'foodsCache',
  'customRecipes',
]);

const PROFILE_ID_PATTERN = /^p[1-9]$/;

export function parseHouseholdMembers(raw: string | undefined | null): HouseholdProfile[] {
  const names = (raw ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .slice(0, MAX_HOUSEHOLD_MEMBERS);

  const effective = names.length > 0 ? names : ['Person 1', 'Person 2'];
  return effective.map((name, index) => ({
    id: `p${index + 1}`,
    name: name.slice(0, 40),
  }));
}

export function getHouseholdProfiles(): HouseholdProfile[] {
  return parseHouseholdMembers(process.env.HOUSEHOLD_MEMBERS);
}

export function isValidProfileId(
  candidate: unknown,
  profiles: HouseholdProfile[] = getHouseholdProfiles()
): candidate is string {
  return (
    typeof candidate === 'string' &&
    PROFILE_ID_PATTERN.test(candidate) &&
    profiles.some((p) => p.id === candidate)
  );
}

/** Server-side scope for a table: the profile id for personal tables, shared otherwise. */
export function scopeForTable(table: SyncTableName, profileId: string): string {
  return SHARED_TABLES.has(table) ? SHARED_SCOPE : profileId;
}

/**
 * Reads the active profile from a request (header first, then `?profile=`).
 * A request that names no profile at all falls back to the first person, so
 * older clients and scripts keep working; a request naming an unknown profile
 * returns null and should be rejected.
 */
export function getRequestProfileId(request?: Request): string | null {
  if (!request) return DEFAULT_PROFILE_ID;
  let candidate = request.headers.get(PROFILE_HEADER)?.trim() || undefined;
  if (!candidate) {
    try {
      candidate = new URL(request.url).searchParams.get('profile')?.trim() || undefined;
    } catch {
      candidate = undefined;
    }
  }
  if (!candidate) return DEFAULT_PROFILE_ID;
  return isValidProfileId(candidate) ? candidate : null;
}
