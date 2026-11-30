'use client';

import { syncRequestHeaders } from '@/lib/db/cloud-sync';
import { getLang } from '@/lib/i18n';

export interface ClientReminderPrefs {
  log: boolean;
  weigh: boolean;
  measure: boolean;
}

export type PushSupport = 'supported' | 'needs-home-screen' | 'unsupported';

/** iPhones only allow notifications for apps added to the Home Screen (iOS 16.4+). */
export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (isIos && !standalone) return 'needs-home-screen';
  return hasApis ? 'supported' : 'unsupported';
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'supported') return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** Asks for permission (must run from a tap) and saves the subscription on the server. */
export async function enableReminders(prefs: ClientReminderPrefs): Promise<'ok' | 'denied' | 'error'> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  try {
    const keyRes = await fetch('/api/push/key', { cache: 'no-store' });
    if (!keyRes.ok) return 'error';
    const { publicKey } = (await keyRes.json()) as { publicKey: string };
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
    return (await saveReminderPrefs(sub, prefs)) ? 'ok' : 'error';
  } catch (err) {
    console.error('Enabling reminders failed:', err);
    return 'error';
  }
}

export async function saveReminderPrefs(sub: PushSubscription, prefs: ClientReminderPrefs): Promise<boolean> {
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: syncRequestHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      subscription: sub.toJSON(),
      prefs,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      lang: getLang(),
    }),
  });
  return res.ok;
}

export async function disableReminders(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await fetch('/api/push/subscribe', {
    method: 'DELETE',
    headers: syncRequestHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}

export async function sendTestReminder(): Promise<number> {
  const res = await fetch(`/api/push/test?lang=${getLang()}`, { method: 'POST', headers: syncRequestHeaders() });
  if (!res.ok) return 0;
  return ((await res.json()) as { sent?: number }).sent ?? 0;
}
