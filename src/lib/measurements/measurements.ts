import type { BodyMeasurementEntry, MeasurementSite } from '@/types/nutrition';
import { profileScopedKey } from '@/lib/household/active-profile';
import { uiLocale } from '@/lib/i18n';

export interface MeasurementSiteInfo {
  id: MeasurementSite;
  /** English label; translated with tr() in the UI. */
  label: string;
  /** Where to put the tape. */
  hint: string;
}

export const MEASUREMENT_SITES: MeasurementSiteInfo[] = [
  { id: 'waist', label: 'Waist', hint: 'At the belly button, relaxed' },
  { id: 'hips', label: 'Hips', hint: 'Widest part of the buttocks' },
  { id: 'chest', label: 'Chest', hint: 'Fullest part, under the arms' },
  { id: 'neck', label: 'Neck', hint: 'Just below the Adam’s apple' },
  { id: 'upperArm', label: 'Upper arm', hint: 'Midway shoulder to elbow' },
  { id: 'thigh', label: 'Thigh', hint: 'Widest part of one thigh' },
  { id: 'calf', label: 'Calf', hint: 'Widest part of one calf' },
];

/** A measurement check is due once a month. */
export const MEASUREMENT_INTERVAL_DAYS = 30;
/** "Remind me later" hides the reminder for this many days. */
export const MEASUREMENT_SNOOZE_DAYS = 3;
const SNOOZE_KEY = 'measurements_snooze_until';

const DAY_MS = 86_400_000;

function isoToUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function addDaysIso(iso: string, days: number): string {
  return new Date(isoToUtcMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((isoToUtcMs(toIso) - isoToUtcMs(fromIso)) / DAY_MS);
}

/** Newest first (by date, then creation time). */
export function sortMeasurements(entries: BodyMeasurementEntry[]): BodyMeasurementEntry[] {
  return [...entries].sort((a, b) =>
    a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt
  );
}

export function latestMeasurement(entries: BodyMeasurementEntry[]): BodyMeasurementEntry | null {
  return sortMeasurements(entries)[0] ?? null;
}

export function nextMeasurementDate(entries: BodyMeasurementEntry[]): string | null {
  const latest = latestMeasurement(entries);
  return latest ? addDaysIso(latest.date, MEASUREMENT_INTERVAL_DAYS) : null;
}

/** Due when nothing was ever measured, or the latest set is a month old or more. */
export function isMeasurementDue(entries: BodyMeasurementEntry[], todayIso: string): boolean {
  const next = nextMeasurementDate(entries);
  return next === null || next <= todayIso;
}

/** Latest value for a site, and its change since the previous and the first measurement that had it. */
export function siteProgress(
  entries: BodyMeasurementEntry[],
  site: MeasurementSite
): { latest: number | null; previous: number | null; first: number | null; history: { date: string; value: number }[] } {
  const history = sortMeasurements(entries)
    .filter((e) => typeof e.sites[site] === 'number')
    .map((e) => ({ date: e.date, value: e.sites[site] as number }))
    .reverse();
  const n = history.length;
  return {
    latest: n > 0 ? history[n - 1].value : null,
    previous: n > 1 ? history[n - 2].value : null,
    first: n > 1 ? history[0].value : null,
    history,
  };
}

/** Parses a user-entered centimetre value ("82,5" or "82.5"). Returns null when blank or invalid. */
export function parseCm(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value > 400) return null;
  return Math.round(value * 10) / 10;
}

/** A centimetre value in the UI language's number format (82.5 / 82,5). */
export function formatCm(value: number): string {
  return value.toLocaleString(uiLocale(), { maximumFractionDigits: 1 });
}

export function formatDelta(delta: number): string {
  const rounded = Math.round(delta * 10) / 10;
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${formatCm(Math.abs(rounded))}`;
}

export function isReminderSnoozed(todayIso: string): boolean {
  try {
    const until = window.localStorage.getItem(profileScopedKey(SNOOZE_KEY));
    return Boolean(until && until > todayIso);
  } catch {
    return false;
  }
}

export function snoozeReminder(todayIso: string): void {
  try {
    window.localStorage.setItem(
      profileScopedKey(SNOOZE_KEY),
      addDaysIso(todayIso, MEASUREMENT_SNOOZE_DAYS)
    );
  } catch {
    // ignore storage errors
  }
}
