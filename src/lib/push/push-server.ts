import { generateVAPIDKeys, sendNotification } from 'web-push';
import { ensureServerSchema, getLibsqlClient } from '@/lib/db/server-db';

/**
 * Web Push for reminders. Keys are created once and stored in the database
 * (or taken from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY), so there is nothing
 * to configure. Subscriptions are stored per household profile.
 */

export interface ReminderPrefs {
  /** Evening nudge when nothing was logged today. */
  log: boolean;
  /** Sunday-evening nudge to weigh in when the last weigh-in is 7+ days old. */
  weigh: boolean;
  /** Sunday-evening nudge when monthly measurements are due. */
  measure: boolean;
}

export const DEFAULT_PREFS: ReminderPrefs = { log: true, weigh: true, measure: true };

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

let cachedKeys: VapidKeys | null = null;

async function ensurePushSchema(): Promise<void> {
  await ensureServerSchema();
  await getLibsqlClient().execute(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      timezone TEXT NOT NULL,
      lang TEXT NOT NULL DEFAULT 'en',
      prefs TEXT NOT NULL,
      subject TEXT NOT NULL,
      last_sent TEXT,
      created_at INTEGER NOT NULL
    )
  `);
}

export async function getVapidKeys(): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPublic && envPrivate) {
    cachedKeys = { publicKey: envPublic, privateKey: envPrivate };
    return cachedKeys;
  }
  await ensurePushSchema();
  const client = getLibsqlClient();
  const row = (
    await client.execute({ sql: 'SELECT value FROM server_metadata WHERE key = ?', args: ['vapid_keys'] })
  ).rows[0] as Record<string, unknown> | undefined;
  if (row && typeof row.value === 'string') {
    cachedKeys = JSON.parse(row.value) as VapidKeys;
    return cachedKeys;
  }
  const generated = generateVAPIDKeys();
  // INSERT OR IGNORE: if two requests race, both then read the same stored pair.
  await client.execute({
    sql: 'INSERT OR IGNORE INTO server_metadata (key, value, updated_at) VALUES (?, ?, ?)',
    args: ['vapid_keys', JSON.stringify(generated), Date.now()],
  });
  const stored = (
    await client.execute({ sql: 'SELECT value FROM server_metadata WHERE key = ?', args: ['vapid_keys'] })
  ).rows[0] as Record<string, unknown>;
  cachedKeys = JSON.parse(String(stored.value)) as VapidKeys;
  return cachedKeys;
}

export function resetPushForTests(): void {
  cachedKeys = null;
}

/** Browser push services (Apple, Google, Mozilla, Microsoft). Nothing else may be stored as a push address. */
const PUSH_SERVICE_HOSTS = ['push.apple.com', 'fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com'];

export function isPushServiceEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.port) return false;
    return PUSH_SERVICE_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export interface SubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function saveSubscription(input: {
  profileId: string;
  subscription: SubscriptionInput;
  timezone: string;
  lang: string;
  prefs: ReminderPrefs;
  subject: string;
}): Promise<void> {
  await ensurePushSchema();
  await getLibsqlClient().execute({
    sql: `INSERT INTO push_subscriptions (endpoint, scope, p256dh, auth, timezone, lang, prefs, subject, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(endpoint) DO UPDATE SET
            scope = excluded.scope, p256dh = excluded.p256dh, auth = excluded.auth,
            timezone = excluded.timezone, lang = excluded.lang, prefs = excluded.prefs,
            subject = excluded.subject`,
    args: [
      input.subscription.endpoint,
      input.profileId,
      input.subscription.keys.p256dh,
      input.subscription.keys.auth,
      input.timezone,
      input.lang === 'uk' ? 'uk' : 'en',
      JSON.stringify(input.prefs),
      input.subject,
      Date.now(),
    ],
  });
}

export async function deleteSubscription(endpoint: string): Promise<void> {
  await ensurePushSchema();
  await getLibsqlClient().execute({ sql: 'DELETE FROM push_subscriptions WHERE endpoint = ?', args: [endpoint] });
}

interface StoredSubscription {
  endpoint: string;
  scope: string;
  p256dh: string;
  auth: string;
  timezone: string;
  lang: 'en' | 'uk';
  prefs: ReminderPrefs;
  subject: string;
  lastSent: string | null;
}

async function listSubscriptions(where = '', args: (string | number)[] = []): Promise<StoredSubscription[]> {
  await ensurePushSchema();
  const res = await getLibsqlClient().execute({ sql: `SELECT * FROM push_subscriptions ${where}`, args });
  return (res.rows as Array<Record<string, unknown>>).map((r) => ({
    endpoint: String(r.endpoint),
    scope: String(r.scope),
    p256dh: String(r.p256dh),
    auth: String(r.auth),
    timezone: String(r.timezone),
    lang: r.lang === 'uk' ? 'uk' : 'en',
    prefs: { ...DEFAULT_PREFS, ...(JSON.parse(String(r.prefs || '{}')) as Partial<ReminderPrefs>) },
    subject: String(r.subject),
    lastSent: typeof r.last_sent === 'string' ? r.last_sent : null,
  }));
}

/** Local calendar date and weekday (0 = Sunday) in a time zone. */
export function localDateParts(timeZone: string, now = new Date()): { date: string; weekday: number } {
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
    weekday: 'short',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return { date: `${get('year')}-${get('month')}-${get('day')}`, weekday: weekdays.indexOf(get('weekday')) };
}

function daysBefore(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - days * 86_400_000).toISOString().slice(0, 10);
}

export interface ReminderMessage {
  kind: 'log' | 'weigh' | 'measure';
  title: string;
  body: string;
  url: string;
}

const TEXT = {
  en: {
    log: { title: 'Don’t forget today’s meals', body: 'Nothing logged yet today. Snap a photo or type what you ate: it takes 30 seconds.' },
    weigh: { title: 'Weigh-in tomorrow morning?', body: 'It’s been a week since your last weigh-in. Weigh in before breakfast to keep your trend accurate.' },
    measure: { title: 'Monthly measurements are due', body: 'Measure waist, hips and more tomorrow morning to see changes the scale misses.' },
  },
  uk: {
    log: { title: 'Не забудьте записати їжу', body: 'Сьогодні ще нічого не записано. Сфотографуйте або опишіть, що ви їли, — це 30 секунд.' },
    weigh: { title: 'Зважитися завтра зранку?', body: 'Минув тиждень від останнього зважування. Зважтеся до сніданку, щоб тренд був точним.' },
    measure: { title: 'Час для щомісячних замірів', body: 'Завтра зранку виміряйте талію, стегна та інше, щоб побачити зміни, яких не показують ваги.' },
  },
} as const;

/** Picks at most one reminder for a person today, or null when nothing is needed. */
export async function pickReminder(sub: Pick<StoredSubscription, 'scope' | 'prefs' | 'lang'>, localDate: string, weekday: number): Promise<ReminderMessage | null> {
  const client = getLibsqlClient();
  const t = TEXT[sub.lang];
  if (sub.prefs.log) {
    const logged = await client.execute({
      sql: 'SELECT 1 FROM food_logs WHERE scope = ? AND date = ? LIMIT 1',
      args: [sub.scope, localDate],
    });
    if (logged.rows.length === 0) return { kind: 'log', ...t.log, url: '/' };
  }
  if (weekday === 0 && sub.prefs.weigh) {
    const recent = await client.execute({
      sql: 'SELECT 1 FROM weight_logs WHERE scope = ? AND date > ? LIMIT 1',
      args: [sub.scope, daysBefore(localDate, 7)],
    });
    if (recent.rows.length === 0) return { kind: 'weigh', ...t.weigh, url: '/trends' };
  }
  if (weekday === 0 && sub.prefs.measure) {
    const recent = await client.execute({
      sql: 'SELECT 1 FROM body_measurements WHERE scope = ? AND date > ? LIMIT 1',
      args: [sub.scope, daysBefore(localDate, 30)],
    });
    if (recent.rows.length === 0) return { kind: 'measure', ...t.measure, url: '/trends' };
  }
  return null;
}

async function sendTo(sub: StoredSubscription, message: { title: string; body: string; url: string; tag?: string }): Promise<'sent' | 'gone' | 'failed'> {
  const keys = await getVapidKeys();
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(message),
      { vapidDetails: { subject: sub.subject, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 6 * 3600 }
    );
    return 'sent';
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await deleteSubscription(sub.endpoint);
      return 'gone';
    }
    console.error('Push send failed:', status, (err as Error).message);
    return 'failed';
  }
}

/** Daily job: sends each subscribed person at most one useful reminder. */
export async function runDailyReminders(now = new Date()): Promise<{ checked: number; sent: number }> {
  const subs = await listSubscriptions();
  let sent = 0;
  for (const sub of subs) {
    const { date, weekday } = localDateParts(sub.timezone, now);
    if (sub.lastSent === date) continue;
    const message = await pickReminder(sub, date, weekday);
    if (!message) continue;
    const result = await sendTo(sub, { ...message, tag: `forkcast-${message.kind}` });
    if (result === 'sent') {
      sent++;
      await getLibsqlClient().execute({
        sql: 'UPDATE push_subscriptions SET last_sent = ? WHERE endpoint = ?',
        args: [date, sub.endpoint],
      });
    }
  }
  return { checked: subs.length, sent };
}

/** Sends a test notification to this person's devices. */
export async function sendTestNotification(profileId: string, lang: string): Promise<number> {
  const subs = await listSubscriptions('WHERE scope = ?', [profileId]);
  const message =
    lang === 'uk'
      ? { title: 'Сповіщення працюють', body: 'Ми нагадаємо ввечері, якщо ви забудете записати їжу.', url: '/' }
      : { title: 'Notifications are on', body: 'We’ll remind you in the evening if you forget to log.', url: '/' };
  let sent = 0;
  for (const sub of subs) {
    if ((await sendTo(sub, { ...message, tag: 'forkcast-test' })) === 'sent') sent++;
  }
  return sent;
}
