import { db, generateId } from '@/lib/db/opencalory-db';
import type { FoodLogEntry } from '@/types/nutrition';

/**
 * Logs copies of existing entries on another day / meal. Returns the new ids so
 * the caller can offer an Undo.
 */
export async function relogEntries(entries: FoodLogEntry[], date: string, mealSlot: string): Promise<string[]> {
  const now = Date.now();
  const copies: FoodLogEntry[] = entries.map((entry, index) => ({
    ...entry,
    id: generateId(),
    date,
    mealSlot,
    createdAt: now + index,
  }));
  await db.foodLogs.bulkAdd(copies);
  return copies.map((c) => c.id);
}

/** The most recently logged distinct foods (by name), newest first. */
export async function recentFoods(limit = 6): Promise<FoodLogEntry[]> {
  const latest = await db.foodLogs.orderBy('createdAt').reverse().limit(80).toArray();
  const seen = new Set<string>();
  const out: FoodLogEntry[] = [];
  for (const entry of latest) {
    const key = entry.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
    if (out.length >= limit) break;
  }
  return out;
}
