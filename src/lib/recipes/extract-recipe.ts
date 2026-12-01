/**
 * Pulls a recipe out of a web page. Most recipe sites embed a schema.org
 * "Recipe" as JSON-LD (it is what search engines read), which gives the title,
 * servings and ingredient lines exactly. Pages without it fall back to their
 * visible text, which the AI reads instead.
 */

export interface PageRecipe {
  title: string;
  servings: number | null;
  ingredients: string[];
  /** Nutrition per serving when the site states it, e.g. "320 kcal". */
  caloriesPerServing: number | null;
}

const MAX_TEXT_CHARS = 14_000;

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function clean(text: unknown): string {
  if (typeof text !== 'string') return '';
  return decodeEntities(text.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function isRecipeType(node: Record<string, unknown>): boolean {
  const t = node['@type'];
  return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'));
}

function findRecipeNode(value: unknown, depth = 0): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || depth > 6) return null;
  if (Array.isArray(value)) {
    for (const v of value) {
      const hit = findRecipeNode(v, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  const node = value as Record<string, unknown>;
  if (isRecipeType(node)) return node;
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const hit = findRecipeNode(node[key], depth + 1);
    if (hit) return hit;
  }
  return null;
}

function parseServings(raw: unknown): number | null {
  const values = Array.isArray(raw) ? raw : [raw];
  for (const v of values) {
    const m = /(\d+(?:[.,]\d+)?)/.exec(String(v ?? ''));
    if (m) {
      const n = Math.round(Number(m[1].replace(',', '.')));
      if (n >= 1 && n <= 100) return n;
    }
  }
  return null;
}

function parseCalories(nutrition: unknown): number | null {
  if (!nutrition || typeof nutrition !== 'object') return null;
  const m = /(\d+(?:[.,]\d+)?)/.exec(String((nutrition as Record<string, unknown>).calories ?? ''));
  if (!m) return null;
  const n = Math.round(Number(m[1].replace(',', '.')));
  return n > 0 && n < 5000 ? n : null;
}

/** The schema.org Recipe embedded in the page, or null when there is none. */
export function extractJsonLdRecipe(html: string): PageRecipe | null {
  const blocks = html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi);
  for (const block of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(block[1].trim());
    } catch {
      continue;
    }
    const node = findRecipeNode(data);
    if (!node) continue;
    const rawIngredients = node.recipeIngredient ?? node.ingredients;
    const ingredients = (Array.isArray(rawIngredients) ? rawIngredients : [])
      .map(clean)
      .filter((line) => line.length > 0)
      .slice(0, 80);
    if (ingredients.length === 0) continue;
    return {
      title: clean(node.name) || 'Imported recipe',
      servings: parseServings(node.recipeYield ?? node.yield),
      ingredients,
      caloriesPerServing: parseCalories(node.nutrition),
    };
  }
  return null;
}

/** The page title and readable text (no scripts, styles or markup), shortened for the AI. */
export function pageText(html: string): { title: string; text: string } {
  const title = clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '');
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  const text = decodeEntities(
    body
      .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|p|li|h[1-6]|div|tr)[^>]*>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  return { title, text: text.slice(0, MAX_TEXT_CHARS) };
}
