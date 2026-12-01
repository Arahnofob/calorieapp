import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { getRequestProfileId } from '@/lib/household/profiles';
import { sendTestNotification } from '@/lib/push/push-server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;
  const profileId = getRequestProfileId(request);
  if (!profileId) {
    return NextResponse.json({ ok: false, error: 'Unknown household profile' }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const lang = new URL(request.url).searchParams.get('lang') ?? 'en';
  const sent = await sendTestNotification(profileId, lang);
  return NextResponse.json({ ok: true, sent }, { headers: NO_STORE_HEADERS });
}
