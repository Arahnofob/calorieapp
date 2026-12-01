import { ensureServerSchema, getLibsqlClient } from '@/lib/db/server-db';

/**
 * Limits household-password guessing. Wrong passwords are counted per client
 * address and in total, in the database (serverless instances share nothing
 * in memory). Correct sign-ins and signed-in devices are never slowed down.
 */

export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
/** Wrong passwords allowed from one address per window. */
export const MAX_FAILURES_PER_CLIENT = 10;
/** Wrong passwords allowed from everyone together per window (spread-out guessing). */
export const MAX_FAILURES_TOTAL = 100;

const GLOBAL_KEY = '*';

let schemaReady: Promise<void> | null = null;

async function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await ensureServerSchema();
      await getLibsqlClient().execute(`
        CREATE TABLE IF NOT EXISTS auth_failures (
          client TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          window_start INTEGER NOT NULL
        )
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

export function resetAttemptLimitForTests(): void {
  schemaReady = null;
}

/** The caller's address as seen by Vercel (first hop of x-forwarded-for). */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const real = request.headers.get('x-real-ip')?.trim();
  return (forwarded || real || 'unknown').slice(0, 64);
}

async function readCount(client: string, now: number): Promise<number> {
  const res = await getLibsqlClient().execute({
    sql: 'SELECT count, window_start FROM auth_failures WHERE client = ?',
    args: [client],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return 0;
  return now - Number(row.window_start) > ATTEMPT_WINDOW_MS ? 0 : Number(row.count);
}

/** Seconds until this client may try again, or 0 when not blocked. */
export async function lockoutSeconds(request: Request, now = Date.now()): Promise<number> {
  try {
    await ensureSchema();
    const res = await getLibsqlClient().execute({
      sql: 'SELECT client, count, window_start FROM auth_failures WHERE client IN (?, ?)',
      args: [clientKey(request), GLOBAL_KEY],
    });
    let wait = 0;
    for (const raw of res.rows as Array<Record<string, unknown>>) {
      const start = Number(raw.window_start);
      if (now - start > ATTEMPT_WINDOW_MS) continue;
      const limit = raw.client === GLOBAL_KEY ? MAX_FAILURES_TOTAL : MAX_FAILURES_PER_CLIENT;
      if (Number(raw.count) >= limit) {
        wait = Math.max(wait, Math.ceil((start + ATTEMPT_WINDOW_MS - now) / 1000));
      }
    }
    return wait;
  } catch (err) {
    // Never lock the household out because the counter itself failed.
    console.error('Attempt limit check failed:', err);
    return 0;
  }
}

/** Records one wrong password for this client and in the total. */
export async function recordFailure(request: Request, now = Date.now()): Promise<void> {
  try {
    await ensureSchema();
    for (const client of [clientKey(request), GLOBAL_KEY]) {
      const current = await readCount(client, now);
      await getLibsqlClient().execute({
        sql: `INSERT INTO auth_failures (client, count, window_start) VALUES (?, ?, ?)
              ON CONFLICT(client) DO UPDATE SET count = excluded.count,
                window_start = CASE WHEN excluded.count = 1 THEN excluded.window_start ELSE auth_failures.window_start END`,
        args: [client, current + 1, now],
      });
    }
  } catch (err) {
    console.error('Attempt limit update failed:', err);
  }
}

/** A correct password clears this client's count (not the total). */
export async function clearFailures(request: Request): Promise<void> {
  try {
    await ensureSchema();
    await getLibsqlClient().execute({ sql: 'DELETE FROM auth_failures WHERE client = ?', args: [clientKey(request)] });
  } catch (err) {
    console.error('Attempt limit reset failed:', err);
  }
}
