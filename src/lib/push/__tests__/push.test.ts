// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendNotification = vi.fn();
vi.mock('web-push', () => ({
  generateVAPIDKeys: () => ({ publicKey: 'PUBKEY', privateKey: 'PRIVKEY' }),
  sendNotification: (...args: unknown[]) => sendNotification(...args),
}));

import { applyTableMutation, ensureServerSchema, resetServerDbForTests } from '@/lib/db/server-db';
import { getVapidKeys, localDateParts, resetPushForTests, runDailyReminders, saveSubscription } from '../push-server';
import { GET as cronGet } from '@/app/api/cron/reminders/route';

const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } });

describe('reminders (web push)', () => {
  beforeEach(async () => {
    delete process.env.CRON_SECRET;
    resetServerDbForTests();
    resetPushForTests();
    sendNotification.mockReset();
    sendNotification.mockResolvedValue({ statusCode: 201 });
    await ensureServerSchema();
  });
  afterEach(() => resetServerDbForTests());

  it('creates VAPID keys once and reuses them', async () => {
    const a = await getVapidKeys();
    resetPushForTests();
    const b = await getVapidKeys();
    expect(a.publicKey).toBe('PUBKEY');
    expect(b).toEqual(a);
  });

  it('works out the local date and weekday in a time zone', () => {
    // 01:00 UTC on Monday Dec 7 is still Sunday Dec 6 in Toronto.
    expect(localDateParts('America/Toronto', new Date('2026-12-07T01:00:00Z'))).toEqual({ date: '2026-12-06', weekday: 0 });
    expect(localDateParts('Not/AZone', new Date('2026-12-01T01:00:00Z')).date).toBe('2026-11-30');
  });

  it('reminds only people who have not logged today, once per day, in their language', async () => {
    const base = { timezone: 'America/Toronto', prefs: { log: true, weigh: false, measure: false }, subject: 'https://x.test' };
    await saveSubscription({ ...base, profileId: 'p1', subscription: sub('https://push.test/1'), lang: 'uk' });
    await saveSubscription({ ...base, profileId: 'p2', subscription: sub('https://push.test/2'), lang: 'en' });
    await applyTableMutation({
      table: 'foodLogs', op: 'put', profileId: 'p2',
      values: [{ id: 'x', date: '2026-11-30', mealSlot: 'lunch', foodId: 'f', name: 'Soup', source: 'staple', amount: 1, unit: 'g',
        nutritionSnapshot: { calories: 100, protein: 1, carbs: 1, fat: 1, fiber: 0, micros: {} }, createdAt: 1 }],
    });

    const now = new Date('2026-12-01T01:00:00Z');
    expect(await runDailyReminders(now)).toEqual({ checked: 2, sent: 1 });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [target, payload] = sendNotification.mock.calls[0];
    expect(target.endpoint).toBe('https://push.test/1');
    expect(JSON.parse(payload).title).toBe('Не забудьте записати їжу');

    // Running again the same day sends nothing.
    expect((await runDailyReminders(now)).sent).toBe(0);
  });

  it('sends a Sunday weigh-in reminder when there is no recent weigh-in', async () => {
    await saveSubscription({ profileId: 'p1', subscription: sub('https://push.test/1'), lang: 'en', timezone: 'America/Toronto',
      prefs: { log: false, weigh: true, measure: false }, subject: 'https://x.test' });
    await runDailyReminders(new Date('2026-12-07T01:00:00Z')); // Sunday evening in Toronto
    expect(JSON.parse(sendNotification.mock.calls[0][1]).title).toBe('Weigh-in tomorrow morning?');
  });

  it('removes subscriptions the push service says are gone', async () => {
    await saveSubscription({ profileId: 'p1', subscription: sub('https://push.test/1'), lang: 'en', timezone: 'UTC',
      prefs: { log: true, weigh: false, measure: false }, subject: 'https://x.test' });
    sendNotification.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
    await runDailyReminders(new Date('2026-12-01T12:00:00Z'));
    expect((await runDailyReminders(new Date('2026-12-01T12:00:00Z'))).checked).toBe(0);
  });

  it('only lets Vercel Cron (or the CRON_SECRET) run the job', async () => {
    expect((await cronGet(new Request('http://x/api/cron/reminders'))).status).toBe(401);
    expect((await cronGet(new Request('http://x/api/cron/reminders', { headers: { 'user-agent': 'vercel-cron/1.0' } }))).status).toBe(200);
    process.env.CRON_SECRET = 'shh';
    expect((await cronGet(new Request('http://x/api/cron/reminders', { headers: { 'user-agent': 'vercel-cron/1.0' } }))).status).toBe(401);
    expect((await cronGet(new Request('http://x/api/cron/reminders', { headers: { authorization: 'Bearer shh' } }))).status).toBe(200);
  });
});

import { isPushServiceEndpoint } from '../push-server';
describe('push address check', () => {
  it('accepts only real browser push services', () => {
    expect(isPushServiceEndpoint('https://web.push.apple.com/QGx1c2VyXzE')).toBe(true);
    expect(isPushServiceEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isPushServiceEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isPushServiceEndpoint('https://evil.example.com/push.apple.com')).toBe(false);
    expect(isPushServiceEndpoint('https://push.apple.com.evil.com/x')).toBe(false);
    expect(isPushServiceEndpoint('http://web.push.apple.com/x')).toBe(false);
    expect(isPushServiceEndpoint('https://web.push.apple.com:8443/x')).toBe(false);
    expect(isPushServiceEndpoint('not a url')).toBe(false);
  });
});
