// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(async (host: string) => {
    if (host === 'intranet.example.com') return [{ address: '10.1.2.3', family: 4 }];
    if (host === 'rebind.example.com') return [{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }];
    return [{ address: '93.184.216.34', family: 4 }];
  }),
}));

import { fetchPublicPage, isPrivateAddress } from '../fetch-page';
import { extractJsonLdRecipe, pageText } from '../extract-recipe';
import { POST as importRecipe } from '@/app/api/ai/recipe-import/route';
import { clearAiRuntimeCaches } from '@/lib/ai/openai-compat';

const RECIPE_PAGE = `<!doctype html><html><head><title>Borscht &amp; more</title>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","name":"x"},
{"@type":["Recipe"],"name":"Ukrainian Borscht &amp; Beans","recipeYield":["6 servings","6"],
"recipeIngredient":["2 medium beets","1 cup <b>shredded</b> cabbage","1 tbsp olive oil"],"nutrition":{"calories":"210 kcal"}}]}</script>
</head><body><nav>menu</nav><h1>Borscht</h1><script>var x=1</script><p>Cook it&nbsp;well.</p></body></html>`;

describe('recipe import: safe page fetching', () => {
  it('knows private and reserved addresses', () => {
    for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.5.4', '192.168.1.10', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it('refuses links that could reach the server itself or a private network', async () => {
    const reject = async (url: string, message: RegExp) => {
      await expect(fetchPublicPage(url)).rejects.toThrow(message);
    };
    await reject('http://localhost:3000/api/db/sync', /public website|unusual port/);
    await reject('http://127.0.0.1/', /public website/);
    await reject('http://169.254.169.254/latest/meta-data/', /public website/);
    await reject('https://intranet.example.com/recipe', /public website/);
    await reject('https://rebind.example.com/recipe', /public website/);
    await reject('ftp://example.com/recipe', /Only http and https/);
    await reject('https://example.com:8443/recipe', /unusual port/);
    await reject('https://user:pass@example.com/recipe', /login/);
    await reject('not a link', /web address/);
  });

  it('checks every redirect too', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: 'http://192.168.0.1/admin' } })
    );
    await expect(fetchPublicPage('https://recipes.example.com/a')).rejects.toThrow(/public website/);
    fetchMock.mockRestore();
  });
});

describe('recipe import: reading the page', () => {
  it('reads the schema.org recipe (nested in @graph, with entities and markup)', () => {
    const r = extractJsonLdRecipe(RECIPE_PAGE);
    expect(r).toEqual({
      title: 'Ukrainian Borscht & Beans',
      servings: 6,
      ingredients: ['2 medium beets', '1 cup shredded cabbage', '1 tbsp olive oil'],
      caloriesPerServing: 210,
    });
    expect(extractJsonLdRecipe('<html><body>No recipe here</body></html>')).toBeNull();
  });

  it('falls back to the readable page text without scripts or menus', () => {
    const { title, text } = pageText(RECIPE_PAGE);
    expect(title).toBe('Borscht & more');
    expect(text).toContain('Cook it well.');
    expect(text).not.toContain('var x');
    expect(text).not.toContain('menu');
  });
});

describe('POST /api/ai/recipe-import', () => {
  beforeEach(() => {
    process.env.AI_BASE_URL = 'https://api.openai.com/v1';
    process.env.AI_API_KEY = 'sk-key';
    process.env.AI_MODEL = 'gpt-4o';
    clearAiRuntimeCaches();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.AI_BASE_URL;
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
  });

  it('opens the page, sends its ingredient lines to the AI and returns the recipe', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith('https://recipes.example.com/')) {
        return new Response(RECIPE_PAGE, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      if (url.includes('api.openai.com')) {
        const prompt = JSON.parse(String(init?.body)).messages[0].content as string;
        expect(prompt).toContain('- 1 cup shredded cabbage');
        expect(prompt).toContain('Servings: 6');
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: 'Ukrainian Borscht & Beans',
                    servings: 6,
                    items: [
                      { name: 'Beets', grams: 300, per100g: { calories: 43, protein: 1.6, carbs: 9.6, fat: 0.2, fiber: 2.8 } },
                      { name: 'Cabbage', grams: 70, per100g: { calories: 25, protein: 1.3, carbs: 5.8, fat: 0.1, fiber: 2.5 } },
                      { name: 'Olive oil', grams: 14, per100g: { calories: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 } },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error('unexpected fetch ' + url);
    });

    const res = await importRecipe(
      new Request('http://localhost/api/ai/recipe-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: 'https://recipes.example.com/borscht', language: 'en' }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({ title: 'Ukrainian Borscht & Beans', servings: 6, sourceUrl: 'https://recipes.example.com/borscht', fromStructuredData: true });
    expect(data.items.map((i: { name: string }) => i.name)).toEqual(['Beets', 'Cabbage', 'Olive oil']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reads pasted recipe text without opening any website', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      expect(url).toContain('api.openai.com');
      const prompt = JSON.parse(String(init?.body)).messages[0].content as string;
      expect(prompt).toContain('2 eggs');
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify({ title: 'Omelette', servings: 1, items: [{ name: 'Eggs', grams: 100, per100g: { calories: 143, protein: 12.6, carbs: 0.7, fat: 9.5, fiber: 0 } }] }) } }] }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    const res = await importRecipe(
      new Request('http://localhost/api/ai/recipe-import', { method: 'POST', body: JSON.stringify({ text: 'Omelette\n2 eggs\n1 tsp butter' }) })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.title).toBe('Omelette');
    expect(data.sourceUrl).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('suggests pasting the ingredients when a site blocks automatic reading', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('denied', { status: 403 }));
    const res = await importRecipe(
      new Request('http://localhost/api/ai/recipe-import', { method: 'POST', body: JSON.stringify({ url: 'https://recipes.example.com/x' }) })
    );
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/paste it here/);
  });

  it('explains a refused or empty link', async () => {
    const call = (url: string) =>
      importRecipe(new Request('http://localhost/api/ai/recipe-import', { method: 'POST', body: JSON.stringify({ url }) }));
    const internal = await call('http://127.0.0.1/admin');
    expect(internal.status).toBe(400);
    expect((await internal.json()).error).toMatch(/public website/);
    expect((await call('')).status).toBe(400);
  });
});
