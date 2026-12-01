import { NextResponse } from 'next/server';
import { aiLanguageInstruction } from '@/lib/ai/language';
import { AiServiceError, callVisionChatCompletion, getServerAiConfig } from '@/lib/ai/openai-compat';
import { AiRecipeImportSchema, parseAiJsonResponse } from '@/lib/ai/schemas';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { enrichMealItemsWithStaples } from '@/lib/foods/staples-search';
import { extractJsonLdRecipe, pageText } from '@/lib/recipes/extract-recipe';
import { fetchPublicPage, PageFetchError } from '@/lib/recipes/fetch-page';

export const maxDuration = 60;

const ITEM_RULES = [
  'Per ingredient give: name (short and clear), grams (the amount used in the WHOLE recipe, > 0), per100g (calories, protein, carbs, fat, fiber) and microsPer100g (sodiumMg, potassiumMg, calciumMg, ironMg, magnesiumMg, zincMg, vitaminAMcg, vitaminCMg, vitaminDMcg, vitaminB6Mg, vitaminB12Mcg, folateMcg, sugarG, addedSugarG, saturatedFatG, cholesterolMg; omit zeros).',
  'Convert cups, spoons, pieces, cans, cloves, slices and "a pinch" into realistic grams. For "to taste" or optional garnish use a small realistic amount. Use raw/uncooked values unless the line says cooked.',
  'Keep the original order. One item per ingredient line; do not merge lines. Leave out plain water only.',
].join('\n');

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
}

/**
 * POST /api/ai/recipe-import  { "url": "https://...", "language": "uk" }
 * Opens the page (public addresses only), reads its recipe and returns the
 * title, servings and ingredients with grams and nutrition for the recipe builder.
 */
export async function POST(request: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;

  let body: { url?: unknown; text?: unknown; language?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return bad('Invalid JSON request body');
  }
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  // Pasted recipe text (for sites that don't allow automatic reading).
  const pasted = typeof body.text === 'string' ? body.text.trim().slice(0, 20_000) : '';
  if (!pasted && (!url || url.length > 2048)) return bad('Paste the link to a recipe page.');
  const language = typeof body.language === 'string' ? body.language : undefined;

  const config = getServerAiConfig();
  if (!config.isConfigured) {
    return bad('AI service is not configured. Please set server environment variables.', 503);
  }

  let html = '';
  let finalUrl: string | null = null;
  if (!pasted) {
    try {
      ({ html, finalUrl } = await fetchPublicPage(url, request.signal));
    } catch (err) {
      if (err instanceof PageFetchError) return bad(err.message, err.status);
      return bad('The website could not be reached.', 502);
    }
  }

  const structured = pasted ? null : extractJsonLdRecipe(html);
  const prompt = structured
    ? [
        'Output JSON immediately without extended thinking.',
        'Turn this recipe into nutrition items.',
        `Title: ${structured.title}`,
        `Servings: ${structured.servings ?? 'not stated (estimate from the amounts)'}`,
        structured.caloriesPerServing ? `The site states about ${structured.caloriesPerServing} kcal per serving; use it only as a sanity check.` : '',
        'Ingredients (one per line):',
        structured.ingredients.map((line) => `- ${line}`).join('\n'),
        ITEM_RULES,
        aiLanguageInstruction(language),
        'Keep "title" as the original recipe title.',
        'Return ONLY compact JSON: {"title":"...","servings":4,"items":[{"name":"Flour","grams":250,"per100g":{"calories":364,"protein":10,"carbs":76,"fat":1,"fiber":2.7},"microsPer100g":{"sodiumMg":2}}]}',
      ]
    : pasted
    ? [
        'Output JSON immediately without extended thinking.',
        'The user pasted a recipe (or just its ingredient list). Turn its ingredients into nutrition items.',
        'If there are no ingredients in it, return {"items":[]}.',
        'Recipe text:',
        pasted,
        ITEM_RULES,
        aiLanguageInstruction(language),
        'Return ONLY compact JSON: {"title":"...","servings":4,"items":[{"name":"Flour","grams":250,"per100g":{"calories":364,"protein":10,"carbs":76,"fat":1,"fiber":2.7},"microsPer100g":{"sodiumMg":2}}]}',
      ]
    : (() => {
        const page = pageText(html);
        return [
          'Output JSON immediately without extended thinking.',
          'Find the recipe on this web page and turn its ingredient list into nutrition items.',
          'If the page has no recipe with an ingredient list, return {"items":[]}.',
          `Page title: ${page.title}`,
          'Page text:',
          page.text,
          ITEM_RULES,
          aiLanguageInstruction(language),
          'Return ONLY compact JSON: {"title":"...","servings":4,"items":[{"name":"Flour","grams":250,"per100g":{"calories":364,"protein":10,"carbs":76,"fat":1,"fiber":2.7},"microsPer100g":{"sodiumMg":2}}]}',
        ];
      })();

  try {
    const raw = await callVisionChatCompletion(
      [{ role: 'user', content: prompt.filter(Boolean).join('\n') }],
      { temperature: 0, maxTokens: 7000, timeoutMs: 45000, signal: request.signal }
    );
    const parsed = parseAiJsonResponse(raw, AiRecipeImportSchema);
    if (parsed.items.length === 0) {
      return bad('No recipe was found on this page. Try the link of the recipe itself.', 422);
    }
    const items = await enrichMealItemsWithStaples(parsed.items);
    return NextResponse.json(
      {
        title: parsed.title || structured?.title || 'Imported recipe',
        servings: parsed.servings ?? structured?.servings ?? 1,
        items,
        ...(finalUrl ? { sourceUrl: finalUrl } : {}),
        fromStructuredData: Boolean(structured),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof AiServiceError) return bad(err.message, err.status);
    return bad(err instanceof Error ? err.message : 'Could not read the recipe', 422);
  }
}
