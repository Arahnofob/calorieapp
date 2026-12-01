// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureServerSchema, resetServerDbForTests } from '@/lib/db/server-db';
import { MAX_FAILURES_PER_CLIENT, resetAttemptLimitForTests } from '../attempt-limit';
import { createSyncSessionToken, SYNC_SESSION_COOKIE } from '../sync-auth';
import { POST as signIn } from '@/app/api/auth/sync-session/route';
import { GET as household } from '@/app/api/household/route';

const signInAs = (passphrase: string, ip: string) =>
  signIn(
    new Request('http://localhost/api/auth/sync-session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({ passphrase }),
    })
  );

describe('wrong-password limit', () => {
  beforeEach(async () => {
    process.env.SYNC_ACCESS_KEY = 'correct horse battery staple';
    resetServerDbForTests();
    resetAttemptLimitForTests();
    await ensureServerSchema();
  });
  afterEach(() => {
    delete process.env.SYNC_ACCESS_KEY;
    resetServerDbForTests();
    resetAttemptLimitForTests();
  });

  it('blocks an address after 10 wrong passwords, even for the right one, and leaves others alone', async () => {
    for (let i = 0; i < MAX_FAILURES_PER_CLIENT; i++) {
      expect((await signInAs('guess' + i, '203.0.113.5')).status).toBe(401);
    }
    const blocked = await signInAs('correct horse battery staple', '203.0.113.5');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await blocked.json()).error).toMatch(/Too many wrong passwords/);

    // Another address still signs in, and that clears nothing for the blocked one.
    expect((await signInAs('correct horse battery staple', '198.51.100.7')).status).toBe(200);
    expect((await signInAs('correct horse battery staple', '203.0.113.5')).status).toBe(429);
  });

  it('counts guesses sent as a Bearer header on any endpoint, but never slows signed-in devices', async () => {
    const bearer = (token: string) =>
      household(new Request('http://localhost/api/household', { headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.9' } }));
    for (let i = 0; i < MAX_FAILURES_PER_CLIENT; i++) {
      expect((await bearer('guess' + i)).status).toBe(401);
    }
    expect((await bearer('correct horse battery staple')).status).toBe(429);

    const cookie = `${SYNC_SESSION_COOKIE}=${encodeURIComponent(createSyncSessionToken())}`;
    const signedIn = await household(new Request('http://localhost/api/household', { headers: { cookie, 'x-forwarded-for': '203.0.113.9' } }));
    expect(signedIn.status).toBe(200);
  });

  it('a correct password resets the count for that address', async () => {
    for (let i = 0; i < MAX_FAILURES_PER_CLIENT - 1; i++) await signInAs('nope', '192.0.2.1');
    expect((await signInAs('correct horse battery staple', '192.0.2.1')).status).toBe(200);
    for (let i = 0; i < MAX_FAILURES_PER_CLIENT - 1; i++) await signInAs('nope', '192.0.2.1');
    expect((await signInAs('correct horse battery staple', '192.0.2.1')).status).toBe(200);
  });
});
