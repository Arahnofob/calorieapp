import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { getRequestProfileId } from '@/lib/household/profiles';
import {
  getActivityDay,
  getLastActivitySync,
  parseKcal,
  saveActivityDay,
  todayInTimeZone,
} from '@/lib/activity/activity-server';

export const dynamic = 'force-dynamic';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_TIMEZONE = process.env.HOUSEHOLD_TIMEZONE?.trim() || 'America/Toronto';

function badRequest(error: string) {
  return NextResponse.json({ ok: false, error }, { status: 400, headers: NO_STORE_HEADERS });
}

function serverError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return NextResponse.json({ ok: false, error: message }, { status: 500, headers: NO_STORE_HEADERS });
}

/** GET /api/activity?date=YYYY-MM-DD: calories burned that day for the current person. */
export async function GET(request: Request) {
  const authError = requireSyncAuth(request);
  if (authError) return authError;
  const profileId = getRequestProfileId(request);
  if (!profileId) return badRequest('Unknown household profile');

  const date = new URL(request.url).searchParams.get('date')?.trim() ?? '';
  if (!ISO_DATE.test(date)) return badRequest('Invalid date. Expected YYYY-MM-DD.');

  try {
    const [day, lastSyncedAt] = await Promise.all([getActivityDay(profileId, date), getLastActivitySync(profileId)]);
    return NextResponse.json({ ok: true, day, lastSyncedAt }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    return serverError(err);
  }
}

/**
 * POST /api/activity?profile=p1&tz=America/Toronto
 * Authorization: Bearer <household password>
 * Body (JSON or form): { "activeKcal": 420, "restingKcal": 1650, "date": "2026-11-30" }
 * Sent by the iPhone Shortcut; date defaults to today in `tz`.
 */
export async function POST(request: Request) {
  const authError = requireSyncAuth(request);
  if (authError) return authError;
  const profileId = getRequestProfileId(request);
  if (!profileId) return badRequest('Unknown household profile');

  let body: Record<string, unknown> = {};
  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      body = ((await request.json()) ?? {}) as Record<string, unknown>;
    } else {
      const form = await request.formData();
      body = Object.fromEntries(form.entries());
    }
  } catch {
    return badRequest('Send JSON like {"activeKcal": 420, "restingKcal": 1650}.');
  }

  const activeKcal = parseKcal(body.activeKcal ?? body.active);
  if (activeKcal === null) return badRequest('activeKcal must be a number of kcal.');
  const restingRaw = body.restingKcal ?? body.resting;
  const restingKcal = restingRaw === undefined || restingRaw === '' ? null : parseKcal(restingRaw);
  if (restingRaw !== undefined && restingRaw !== '' && restingKcal === null) {
    return badRequest('restingKcal must be a number of kcal.');
  }

  const url = new URL(request.url);
  const tz = url.searchParams.get('tz')?.trim() || DEFAULT_TIMEZONE;
  const bodyDate = typeof body.date === 'string' ? body.date.trim().slice(0, 10) : '';
  const date = ISO_DATE.test(bodyDate) ? bodyDate : todayInTimeZone(tz);

  try {
    const day = await saveActivityDay(profileId, { date, activeKcal, restingKcal });
    return NextResponse.json({ ok: true, day }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    return serverError(err);
  }
}
