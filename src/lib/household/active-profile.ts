/**
 * Client-side helpers for the household profile chosen on this device.
 *
 * Each profile gets its own IndexedDB database, so switching profile reloads
 * the page to reopen the app against that person's data.
 */

import type { HouseholdProfile } from './profiles';

const ACTIVE_PROFILE_KEY = 'household_active_profile';
const PROFILES_CACHE_KEY = 'household_profiles_cache';

function safeGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export function getActiveProfileId(): string | null {
  const value = safeGet(ACTIVE_PROFILE_KEY);
  return value && /^p[1-9]$/.test(value) ? value : null;
}

export function setActiveProfileId(profileId: string): void {
  safeSet(ACTIVE_PROFILE_KEY, profileId);
}

/** Namespaces a localStorage key by the active profile so sync flags never leak between people. */
export function profileScopedKey(key: string): string {
  const profileId = getActiveProfileId();
  return profileId ? `${key}:${profileId}` : key;
}

export function getCachedProfiles(): HouseholdProfile[] {
  const raw = safeGet(PROFILES_CACHE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is HouseholdProfile =>
        Boolean(p) &&
        typeof (p as HouseholdProfile).id === 'string' &&
        typeof (p as HouseholdProfile).name === 'string'
    );
  } catch {
    return [];
  }
}

export function setCachedProfiles(profiles: HouseholdProfile[]): void {
  safeSet(PROFILES_CACHE_KEY, JSON.stringify(profiles));
}

export function getActiveProfile(): HouseholdProfile | null {
  const id = getActiveProfileId();
  if (!id) return null;
  return getCachedProfiles().find((p) => p.id === id) ?? { id, name: id.toUpperCase() };
}

/** Switches the person using this device and reloads into their data. */
export function switchToProfile(profileId: string): void {
  setActiveProfileId(profileId);
  if (typeof window !== 'undefined') {
    // A full reload (not a client-side route change) is required: the local
    // database singleton is opened per profile when the app boots.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/');
  }
}

export async function fetchHouseholdProfiles(signal?: AbortSignal): Promise<HouseholdProfile[] | null> {
  try {
    const res = await fetch('/api/household', { cache: 'no-store', signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { profiles?: HouseholdProfile[] };
    if (!Array.isArray(data.profiles)) return null;
    setCachedProfiles(data.profiles);
    return data.profiles;
  } catch {
    return null;
  }
}
