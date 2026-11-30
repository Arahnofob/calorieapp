import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS } from '@/lib/auth/sync-auth';
import { runDailyReminders } from '@/lib/push/push-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const header = request.headers.get('authorization') ?? '';
    const expected = `Bearer ${secret}`;
    return header.length === expected.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected));
  }
  // Without CRON_SECRET, accept Vercel's scheduler. Worst case someone else
  // triggers it: each person still gets at most one reminder per day.
  return /vercel-cron/i.test(request.headers.get('user-agent') ?? '');
}

/** Daily reminder job, run by Vercel Cron (see vercel.json). */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS });
  }
  const result = await runDailyReminders();
  return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE_HEADERS });
}
