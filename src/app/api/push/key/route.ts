import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { getVapidKeys } from '@/lib/push/push-server';

export const dynamic = 'force-dynamic';

/** Public key the browser needs to subscribe to reminders. */
export async function GET(request: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;
  const { publicKey } = await getVapidKeys();
  return NextResponse.json({ publicKey }, { headers: NO_STORE_HEADERS });
}
