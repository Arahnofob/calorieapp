import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  applyTableMutation,
  ensureServerSchema,
  getAllCentralTables,
  getHouseholdDay,
  resetServerDbForTests,
  syncCentralTables,
} from '@/lib/db/server-db';
import {
  getRequestProfileId,
  isValidProfileId,
  parseHouseholdMembers,
  PROFILE_HEADER,
} from '@/lib/household/profiles';
import { GET as householdGet } from '@/app/api/household/route';
import { GET as householdDayGet } from '@/app/api/household/day/route';
import { GET as syncGet, POST as syncPost } from '@/app/api/db/sync/route';
import { GET as sessionGet } from '@/app/api/auth/sync-session/route';
import type { CustomRecipe, FoodLogEntry, UserGoals } from '@/types/nutrition';

const makeLog = (id: string, date = '2026-11-30', calories = 300): FoodLogEntry => ({
  id,
  date,
  mealSlot: 'lunch',
  foodId: 'staple:oats',
  name: `Food ${id}`,
  source: 'staple',
  amount: 100,
  unit: 'g',
  nutritionSnapshot: { calories, protein: 10, carbs: 40, fat: 5, fiber: 3, micros: {} },
  createdAt: 1_700_000_000_000,
});

const makeGoals = (dailyCalories: number, updatedAt = 1000): UserGoals => ({
  id: 'active',
  dailyCalories,
  proteinG: 120,
  carbsG: 200,
  fatG: 60,
  fiberG: 30,
  micronutrientTargets: {},
  updatedAt,
});

const makeRecipe = (id: string): CustomRecipe => ({
  id,
  name: `Recipe ${id}`,
  ingredients: [],
  basis: 'perServing',
  totalGrams: 300,
  nutrientsPerBasis: { calories: 450, protein: 30, carbs: 50, fat: 12, fiber: 6 },
  micronutrientsPerBasis: {},
  defaultServings: 2,
  createdAt: 1_700_000_000_000,
});

describe('household profiles', () => {
  it('parses member names into stable profile ids with a two-person default', () => {
    expect(parseHouseholdMembers('Alex, Sam')).toEqual([
      { id: 'p1', name: 'Alex' },
      { id: 'p2', name: 'Sam' },
    ]);
    expect(parseHouseholdMembers('')).toEqual([
      { id: 'p1', name: 'Person 1' },
      { id: 'p2', name: 'Person 2' },
    ]);
    expect(parseHouseholdMembers(' , ,Solo')).toEqual([{ id: 'p1', name: 'Solo' }]);
  });

  it('validates profile ids against the configured household', () => {
    const profiles = parseHouseholdMembers('Alex,Sam');
    expect(isValidProfileId('p1', profiles)).toBe(true);
    expect(isValidProfileId('p2', profiles)).toBe(true);
    expect(isValidProfileId('p3', profiles)).toBe(false);
    expect(isValidProfileId("p1' OR 1=1", profiles)).toBe(false);
  });

  it('reads the profile from the header or query, defaulting to the first person', () => {
    const withHeader = new Request('http://localhost/x', { headers: { [PROFILE_HEADER]: 'p2' } });
    expect(getRequestProfileId(withHeader)).toBe('p2');
    expect(getRequestProfileId(new Request('http://localhost/x?profile=p2'))).toBe('p2');
    expect(getRequestProfileId(new Request('http://localhost/x'))).toBe('p1');
    expect(getRequestProfileId(new Request('http://localhost/x?profile=p9'))).toBeNull();
  });
});

describe('household data separation (server-db)', () => {
  beforeEach(async () => {
    delete process.env.SYNC_ACCESS_KEY;
    resetServerDbForTests();
    await ensureServerSchema();
  });

  afterEach(() => {
    resetServerDbForTests();
  });

  it('keeps diaries and goals personal while foods and recipes are shared', async () => {
    await applyTableMutation({ table: 'foodLogs', op: 'put', values: [makeLog('a1')], profileId: 'p1' });
    await applyTableMutation({ table: 'foodLogs', op: 'put', values: [makeLog('b1')], profileId: 'p2' });
    // Both people use the same fixed goals id ('active') without colliding.
    await applyTableMutation({ table: 'userGoals', op: 'put', values: [makeGoals(2400)], profileId: 'p1' });
    await applyTableMutation({ table: 'userGoals', op: 'put', values: [makeGoals(1800)], profileId: 'p2' });
    await applyTableMutation({ table: 'customRecipes', op: 'put', values: [makeRecipe('r1')], profileId: 'p2' });

    const p1 = await getAllCentralTables('p1');
    const p2 = await getAllCentralTables('p2');

    expect(p1.tables.foodLogs.map((l) => l.id)).toEqual(['a1']);
    expect(p2.tables.foodLogs.map((l) => l.id)).toEqual(['b1']);
    expect(p1.tables.userGoals[0].dailyCalories).toBe(2400);
    expect(p2.tables.userGoals[0].dailyCalories).toBe(1800);
    expect(p1.tables.customRecipes.map((r) => r.id)).toEqual(['r1']);
    expect(p2.tables.customRecipes.map((r) => r.id)).toEqual(['r1']);
  });

  it("never lets one person's deletes, clears or restores remove the other's data", async () => {
    await applyTableMutation({ table: 'foodLogs', op: 'put', values: [makeLog('a1')], profileId: 'p1' });
    await applyTableMutation({ table: 'foodLogs', op: 'put', values: [makeLog('b1')], profileId: 'p2' });
    await applyTableMutation({ table: 'customRecipes', op: 'put', values: [makeRecipe('r1')], profileId: 'p1' });

    // Deleting an id that only exists for p2, as p1, does nothing to p2.
    await applyTableMutation({ table: 'foodLogs', op: 'delete', keys: ['b1'], profileId: 'p1' });
    // Clearing personal data only clears your own.
    await applyTableMutation({ table: 'foodLogs', op: 'clear', profileId: 'p1' });
    // Clearing a shared table from one phone is ignored.
    await applyTableMutation({ table: 'customRecipes', op: 'clear', profileId: 'p1' });
    // A replace-restore by p1 with an empty backup leaves p2 and shared data alone.
    await syncCentralTables({}, 'replace', 'p1');

    const p1 = await getAllCentralTables('p1');
    const p2 = await getAllCentralTables('p2');
    expect(p1.tables.foodLogs).toEqual([]);
    expect(p2.tables.foodLogs.map((l) => l.id)).toEqual(['b1']);
    expect(p2.tables.customRecipes.map((r) => r.id)).toEqual(['r1']);
    // p1's own delete tombstone for 'b1' is not visible to p2.
    expect(p2.tables.tombstones.find((t) => t.recordId === 'b1')).toBeUndefined();
  });

  it('keeps body measurements personal', async () => {
    const m = (id: string, waist: number) => ({ id, date: '2026-11-30', sites: { waist }, createdAt: 1, updatedAt: 1 });
    await applyTableMutation({ table: 'bodyMeasurements', op: 'put', values: [m('m1', 80)], profileId: 'p1' });
    await applyTableMutation({ table: 'bodyMeasurements', op: 'put', values: [m('m2', 70)], profileId: 'p2' });
    expect((await getAllCentralTables('p1')).tables.bodyMeasurements.map((x) => x.sites.waist)).toEqual([80]);
    expect((await getAllCentralTables('p2')).tables.bodyMeasurements.map((x) => x.sites.waist)).toEqual([70]);
  });

  it('merges a sync push into the pushing profile only', async () => {
    await syncCentralTables(
      { foodLogs: [makeLog('a1')], customRecipes: [makeRecipe('r1')] },
      'merge',
      'p1'
    );
    const merged = await syncCentralTables({ foodLogs: [makeLog('b1')] }, 'merge', 'p2');
    expect(merged.tables.foodLogs.map((l) => l.id)).toEqual(['b1']);
    expect(merged.tables.customRecipes.map((r) => r.id)).toEqual(['r1']);
    expect((await getAllCentralTables('p1')).tables.foodLogs.map((l) => l.id)).toEqual(['a1']);
  });

  it('returns a read-only day snapshot for one member', async () => {
    await applyTableMutation({
      table: 'foodLogs',
      op: 'put',
      values: [makeLog('b1', '2026-11-30', 500), makeLog('b2', '2026-11-29', 900)],
      profileId: 'p2',
    });
    await applyTableMutation({ table: 'userGoals', op: 'put', values: [makeGoals(1800)], profileId: 'p2' });

    const day = await getHouseholdDay('p2', '2026-11-30');
    expect(day.entries.map((e) => e.id)).toEqual(['b1']);
    expect(day.goals?.dailyCalories).toBe(1800);
    expect((await getHouseholdDay('p1', '2026-11-30')).entries).toEqual([]);
  });
});

describe('household API routes', () => {
  const originalVercel = process.env.VERCEL;

  beforeEach(async () => {
    delete process.env.SYNC_ACCESS_KEY;
    process.env.HOUSEHOLD_MEMBERS = 'Alex,Sam';
    resetServerDbForTests();
    await ensureServerSchema();
  });

  afterEach(() => {
    delete process.env.HOUSEHOLD_MEMBERS;
    delete process.env.SYNC_ACCESS_KEY;
    if (originalVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = originalVercel;
    resetServerDbForTests();
  });

  it('lists household members', async () => {
    const res = await householdGet(new Request('http://localhost/api/household'));
    expect(await res.json()).toEqual({
      ok: true,
      profiles: [
        { id: 'p1', name: 'Alex' },
        { id: 'p2', name: 'Sam' },
      ],
    });
  });

  it('syncs per profile through /api/db/sync and rejects unknown profiles', async () => {
    const post = (profile: string, body: unknown) =>
      syncPost(
        new Request('http://localhost/api/db/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', [PROFILE_HEADER]: profile },
          body: JSON.stringify(body),
        })
      );

    expect((await post('p2', { action: 'mutate', table: 'foodLogs', op: 'put', values: [makeLog('b1')] })).status).toBe(200);
    expect((await post('p7', { action: 'mutate', table: 'foodLogs', op: 'put', values: [makeLog('x')] })).status).toBe(400);

    const p2 = await (
      await syncGet(new Request('http://localhost/api/db/sync', { headers: { [PROFILE_HEADER]: 'p2' } }))
    ).json();
    const p1 = await (
      await syncGet(new Request('http://localhost/api/db/sync', { headers: { [PROFILE_HEADER]: 'p1' } }))
    ).json();
    expect(p2.tables.foodLogs.map((l: FoodLogEntry) => l.id)).toEqual(['b1']);
    expect(p1.tables.foodLogs).toEqual([]);
  });

  it("serves another member's day and validates input", async () => {
    await applyTableMutation({ table: 'foodLogs', op: 'put', values: [makeLog('b1')], profileId: 'p2' });
    const ok = await householdDayGet(new Request('http://localhost/api/household/day?profile=p2&date=2026-11-30'));
    const body = await ok.json();
    expect(body.entries.map((e: FoodLogEntry) => e.id)).toEqual(['b1']);

    expect((await householdDayGet(new Request('http://localhost/api/household/day?profile=p5&date=2026-11-30'))).status).toBe(400);
    expect((await householdDayGet(new Request('http://localhost/api/household/day?profile=p2&date=yesterday'))).status).toBe(400);
  });

  it('requires a household password on Vercel before sharing any data', async () => {
    process.env.VERCEL = '1';
    const status = await (await sessionGet(new Request('http://localhost/api/auth/sync-session'))).json();
    expect(status).toEqual({ authRequired: true, authenticated: false, setupRequired: true });

    const blocked = await householdGet(new Request('http://localhost/api/household'));
    expect(blocked.status).toBe(503);
    expect((await syncGet(new Request('http://localhost/api/db/sync'))).status).toBe(503);

    process.env.SYNC_ACCESS_KEY = 'our-secret';
    const withBearer = await householdGet(
      new Request('http://localhost/api/household', { headers: { Authorization: 'Bearer our-secret' } })
    );
    expect(withBearer.status).toBe(200);
  });
});
