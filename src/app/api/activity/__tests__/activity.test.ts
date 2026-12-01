// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureServerSchema, resetServerDbForTests } from '@/lib/db/server-db';
import { parseKcal, resetActivityForTests, todayInTimeZone } from '@/lib/activity/activity-server';
import { GET, POST, PUT } from '../route';

const BASE = 'http://localhost/api/activity';

function post(query: string, body: unknown, auth = 'Bearer house-pass', type = 'application/json') {
  return POST(
    new Request(`${BASE}?${query}`, {
      method: 'POST',
      headers: { authorization: auth, 'content-type': type },
      body: type === 'application/json' ? JSON.stringify(body) : (body as string),
    })
  );
}

function get(query: string, profile = 'p1') {
  return GET(new Request(`${BASE}?${query}`, { headers: { authorization: 'Bearer house-pass', 'x-household-profile': profile } }));
}

describe('burned calories (Apple Health Shortcut)', () => {
  beforeEach(async () => {
    process.env.SYNC_ACCESS_KEY = 'house-pass';
    process.env.HOUSEHOLD_MEMBERS = 'Alex,Sam';
    resetServerDbForTests();
    resetActivityForTests();
    await ensureServerSchema();
  });
  afterEach(() => {
    delete process.env.SYNC_ACCESS_KEY;
    delete process.env.HOUSEHOLD_MEMBERS;
    resetServerDbForTests();
    resetActivityForTests();
  });

  it('reads numbers the way Shortcuts sends them', () => {
    expect(parseKcal(420.4)).toBe(420);
    expect(parseKcal('420,6')).toBe(421);
    expect(parseKcal('1 650 kcal')).toBe(1650);
    expect(parseKcal('1 650')).toBe(1650);
    expect(parseKcal('')).toBeNull();
    expect(parseKcal('abc')).toBeNull();
    expect(parseKcal(-5)).toBeNull();
    expect(parseKcal(50000)).toBeNull();
  });

  it('rejects requests without the household password', async () => {
    const res = await post('profile=p1', { activeKcal: 300 }, 'Bearer wrong');
    expect(res.status).toBe(401);
  });

  it('stores the day per person and returns it to Today', async () => {
    const res = await post('profile=p1&tz=America/Toronto', { activeKcal: '412,5', restingKcal: 1650, date: '2026-11-30' });
    expect(res.status).toBe(200);

    const mine = await (await get('date=2026-11-30', 'p1')).json();
    expect(mine.day).toMatchObject({ date: '2026-11-30', activeKcal: 413, restingKcal: 1650 });
    expect(mine.lastSyncedAt).toBeGreaterThan(0);

    const partner = await (await get('date=2026-11-30', 'p2')).json();
    expect(partner.day).toBeNull();
    expect(partner.lastSyncedAt).toBeNull();
  });

  it('updates during the day and keeps resting energy when a run sends only active', async () => {
    await post('profile=p2', { activeKcal: 100, restingKcal: 900, date: '2026-11-30' });
    await post('profile=p2', { activeKcal: 350, date: '2026-11-30' });
    const body = await (await get('date=2026-11-30', 'p2')).json();
    expect(body.day).toMatchObject({ activeKcal: 350, restingKcal: 900 });
  });

  it('defaults the date to today in the given time zone and accepts form bodies', async () => {
    const res = await post('profile=p1&tz=America/Toronto', 'activeKcal=250', 'Bearer house-pass', 'application/x-www-form-urlencoded');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.day.date).toBe(todayInTimeZone('America/Toronto'));
    expect(data.day.restingKcal).toBeNull();
  });

  it('stores calories burned typed in by hand apart from Apple Health', async () => {
    const put = (body: unknown, profile = 'p1') =>
      PUT(
        new Request(BASE, {
          method: 'PUT',
          headers: { authorization: 'Bearer house-pass', 'x-household-profile': profile, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
      );
    expect((await put({ date: '2026-12-01', manualKcal: 300 })).status).toBe(200);
    // A later Shortcut run doesn't touch the manual number.
    await post('profile=p1', { activeKcal: 420, restingKcal: 1600, date: '2026-12-01' });
    let body = await (await get('date=2026-12-01')).json();
    expect(body.manualKcal).toBe(300);
    expect(body.day).toMatchObject({ activeKcal: 420, restingKcal: 1600 });

    // Only for this person, and 0 clears it.
    expect((await (await get('date=2026-12-01', 'p2')).json()).manualKcal).toBe(0);
    await put({ date: '2026-12-01', manualKcal: 0 });
    body = await (await get('date=2026-12-01')).json();
    expect(body.manualKcal).toBe(0);

    expect((await put({ date: 'today', manualKcal: 100 })).status).toBe(400);
    expect((await put({ date: '2026-12-01', manualKcal: 'lots' })).status).toBe(400);
    const anon = await PUT(new Request(BASE, { method: 'PUT', body: JSON.stringify({ date: '2026-12-01', manualKcal: 1 }) }));
    expect(anon.status).toBe(401);
  });

  it('explains bad input', async () => {
    expect((await post('profile=p1', { activeKcal: 'lots' })).status).toBe(400);
    expect((await post('profile=p9', { activeKcal: 100 })).status).toBe(400);
    expect((await get('date=yesterday')).status).toBe(400);
  });
});
