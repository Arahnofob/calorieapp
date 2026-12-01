import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { getHouseholdProfiles } from '@/lib/household/profiles';

export const dynamic = 'force-dynamic';

export async function GET(request?: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;

  return NextResponse.json(
    { ok: true, profiles: getHouseholdProfiles() },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
