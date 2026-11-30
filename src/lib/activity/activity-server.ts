import { ensureServerSchema, getLibsqlClient } from '@/lib/db/server-db';

/**
 * Calories burned per person per day, sent by an iPhone Shortcut that reads
 * Apple Health (Active Energy and Resting Energy). Stored on the server only:
 * the Shortcut writes here and Today reads it back.
 */

export interface ActivityDay {
  date: string;
  activeKcal: number;
  /** Resting (basal) energy; null when the Shortcut only sends active energy. */
  restingKcal: number | null;
  updatedAt: number;
}

let schemaReady: Promise<void> | null = null;

async function ensureActivitySchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await ensureServerSchema();
      await getLibsqlClient().execute(`
        CREATE TABLE IF NOT EXISTS activity_days (
          scope TEXT NOT NULL,
          date TEXT NOT NULL,
          active_kcal REAL NOT NULL,
          resting_kcal REAL,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY (scope, date)
        )
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

export function resetActivityForTests(): void {
  schemaReady = null;
}

export async function saveActivityDay(
  profileId: string,
  day: { date: string; activeKcal: number; restingKcal: number | null }
): Promise<ActivityDay> {
  await ensureActivitySchema();
  const updatedAt = Date.now();
  // A Shortcut run that couldn't read resting energy keeps the earlier value.
  await getLibsqlClient().execute({
    sql: `INSERT INTO activity_days (scope, date, active_kcal, resting_kcal, updated_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(scope, date) DO UPDATE SET
            active_kcal = excluded.active_kcal,
            resting_kcal = COALESCE(excluded.resting_kcal, activity_days.resting_kcal),
            updated_at = excluded.updated_at`,
    args: [profileId, day.date, day.activeKcal, day.restingKcal, updatedAt],
  });
  return (await getActivityDay(profileId, day.date)) ?? { ...day, updatedAt };
}

export async function getActivityDay(profileId: string, date: string): Promise<ActivityDay | null> {
  await ensureActivitySchema();
  const res = await getLibsqlClient().execute({
    sql: 'SELECT date, active_kcal, resting_kcal, updated_at FROM activity_days WHERE scope = ? AND date = ?',
    args: [profileId, date],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    date: String(row.date),
    activeKcal: Number(row.active_kcal),
    restingKcal: row.resting_kcal === null || row.resting_kcal === undefined ? null : Number(row.resting_kcal),
    updatedAt: Number(row.updated_at),
  };
}

/** Last time this person's Shortcut sent anything (for the Settings status). */
export async function getLastActivitySync(profileId: string): Promise<number | null> {
  await ensureActivitySchema();
  const res = await getLibsqlClient().execute({
    sql: 'SELECT MAX(updated_at) AS last FROM activity_days WHERE scope = ?',
    args: [profileId],
  });
  const last = (res.rows[0] as Record<string, unknown> | undefined)?.last;
  return last === null || last === undefined ? null : Number(last);
}

/**
 * Reads a calorie number the way iOS Shortcuts may send it: a number, a
 * string, a decimal comma ("420,5"), or with a unit ("420 kcal", "1 234").
 * Returns null for anything that isn't a sensible daily value.
 */
export function parseKcal(value: unknown): number | null {
  let n: number;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const cleaned = value.replace(/[\s  ]/g, '').replace(/kcal|cal|ккал/gi, '').replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
    n = Number(cleaned);
  } else {
    return null;
  }
  if (!Number.isFinite(n) || n < 0 || n > 20000) return null;
  return Math.round(n);
}

export function todayInTimeZone(timeZone: string, now = new Date()): string {
  let tz = timeZone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = 'America/Toronto';
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
