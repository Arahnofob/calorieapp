import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { getHouseholdDay } from '@/lib/db/server-db';
import { isValidProfileId } from '@/lib/household/profiles';

export const dynamic = 'force-dynamic';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/household/day?profile=p2&date=2026-11-30 — another member's day (read-only). */
export async function GET(request: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const profileId = searchParams.get('profile')?.trim() ?? '';
  const date = searchParams.get('date')?.trim() ?? '';

  if (!isValidProfileId(profileId)) {
    return NextResponse.json(
      { ok: false, error: 'Unknown household profile' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (!ISO_DATE.test(date)) {
    return NextResponse.json(
      { ok: false, error: 'Invalid date. Expected YYYY-MM-DD.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const day = await getHouseholdDay(profileId, date);
    return NextResponse.json(
      { ok: true, profileId, date, ...day },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
