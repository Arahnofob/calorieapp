import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { getRequestProfileId } from '@/lib/household/profiles';
import { DEFAULT_PREFS, deleteSubscription, saveSubscription, isPushServiceEndpoint, type ReminderPrefs } from '@/lib/push/push-server';

export const dynamic = 'force-dynamic';

function bad(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;
  const profileId = getRequestProfileId(request);
  if (!profileId) return bad('Unknown household profile');

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return bad('Invalid JSON');
  }
  const sub = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
  if (
    !sub ||
    typeof sub.endpoint !== 'string' ||
    !isPushServiceEndpoint(sub.endpoint) ||
    typeof sub.keys?.p256dh !== 'string' ||
    typeof sub.keys?.auth !== 'string'
  ) {
    return bad('Invalid push subscription');
  }
  const rawPrefs = (body.prefs ?? {}) as Partial<ReminderPrefs>;
  const prefs: ReminderPrefs = {
    log: rawPrefs.log ?? DEFAULT_PREFS.log,
    weigh: rawPrefs.weigh ?? DEFAULT_PREFS.weigh,
    measure: rawPrefs.measure ?? DEFAULT_PREFS.measure,
  };
  // The push services require a contact URL; the app's own address works.
  const subject = `https://${new URL(request.url).host}`;
  await saveSubscription({
    profileId,
    subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
    timezone: typeof body.timezone === 'string' ? body.timezone.slice(0, 64) : 'America/Toronto',
    lang: body.lang === 'uk' ? 'uk' : 'en',
    prefs,
    subject,
  });
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}

export async function DELETE(request: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    // fall through
  }
  if (typeof body.endpoint !== 'string') return bad('Missing endpoint');
  await deleteSubscription(body.endpoint);
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
