import foodWords from './food-words.json';
import { damerauLevenshtein } from './fts-query';

/**
 * Food-search spelling correction ("cooked rise" -> "cooked rice").
 *
 * Built from the catalog (scripts/build-food-words.cjs): words of the
 * reference foods with their frequency are the correction targets, and words
 * common in product names ("risotto", "kombucha") are left alone. Only an
 * unknown English word one letter away from a common food word (two for long
 * words), starting with the same letter, is corrected.
 */

const TARGETS = new Map<string, number>(foodWords.targets as [string, number][]);
const KNOWN = new Set<string>([...TARGETS.keys(), ...(foodWords.known as string[])]);
/** Only reasonably common food words are offered as corrections. */
const MIN_TARGET_FREQUENCY = 5;
const TARGET_LIST = [...TARGETS.entries()].filter(([, n]) => n >= MIN_TARGET_FREQUENCY);

function isKnown(word: string): boolean {
  if (KNOWN.has(word)) return true;
  // Plurals and singulars count as known ("tomatoes", "berry").
  if (word.endsWith('es') && KNOWN.has(word.slice(0, -2))) return true;
  if (word.endsWith('s') && KNOWN.has(word.slice(0, -1))) return true;
  return KNOWN.has(`${word}s`) || KNOWN.has(`${word}es`);
}

/** The best correction for one lower-case word, or null to keep it. */
export function correctFoodWord(word: string): string | null {
  if (word.length < 4 || !/^[a-z]+$/.test(word) || isKnown(word)) return null;
  const maxDistance = word.length >= 8 ? 2 : 1;
  let best: { word: string; distance: number; frequency: number } | null = null;
  for (const [candidate, frequency] of TARGET_LIST) {
    if (candidate[0] !== word[0] || Math.abs(candidate.length - word.length) > maxDistance) continue;
    const distance = damerauLevenshtein(word, candidate);
    if (distance === 0 || distance > maxDistance) continue;
    if (!best || distance < best.distance || (distance === best.distance && frequency > best.frequency)) {
      best = { word: candidate, distance, frequency };
    }
  }
  return best?.word ?? null;
}

/**
 * The corrected search text, or null when nothing needs correcting.
 * Keeps the words the user typed that are fine, in their order.
 */
export function correctFoodQuery(query: string): string | null {
  const parts = query.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  let changed = false;
  const corrected = parts.map((part) => {
    const lower = part.toLowerCase();
    const fixed = correctFoodWord(lower);
    if (fixed) {
      changed = true;
      return fixed;
    }
    return part;
  });
  return changed ? corrected.join(' ') : null;
}
