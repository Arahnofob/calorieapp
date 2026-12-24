/* Shared helpers for the end-to-end check (run with: node e2e/full-check.cjs). */
const { chromium, devices } = require('playwright');

const BASE = process.env.E2E_BASE || 'http://localhost:3100';
const PASSWORD = process.env.E2E_PASSWORD || 'test-pass';
const OUT = process.env.E2E_OUT || require('os').tmpdir();

const results = [];
function record(area, name, ok, detail = '') {
  results.push({ area, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${area}] ${name}${detail ? ' — ' + detail : ''}`);
}

async function check(area, name, page, fn) {
  try {
    const detail = await fn();
    record(area, name, true, typeof detail === 'string' ? detail : '');
  } catch (e) {
    record(area, name, false, String(e.message || e).split('\n')[0]);
    if (page) {
      await page.screenshot({ path: `${OUT}/fail-${area}-${name}.png`.replace(/[^\w./-]+/g, '_') }).catch(() => {});
      // Start the next check from a clean Today screen so one failure doesn't cascade.
      await page.keyboard.press('Escape').catch(() => {});
      await page.goto(BASE + '/').catch(() => {});
      await page.getByTestId('calories-card').waitFor({ timeout: 10000 }).catch(() => {});
    }
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function newPhone(browser, { profile = 'p1', lang, theme = 'light', mockAi = true } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1 });
  // Count interface sounds (Web Audio tones) so tests can check them.
  await ctx.addInitScript(() => {
    window.__tones = 0;
    const orig = BaseAudioContext.prototype.createOscillator;
    BaseAudioContext.prototype.createOscillator = function () { window.__tones++; return orig.call(this); };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|_vercel|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  if (mockAi) await mockAiRoutes(page);
  await page.goto(BASE + '/');
  await page.evaluate(([t, l]) => {
    localStorage.setItem('opencalory-theme', t);
    if (l) localStorage.setItem('forkcast-lang', l);
  }, [theme, lang]);
  await page.reload();
  await page.getByLabel(/sync access passphrase|Пароль доступу/i).fill(PASSWORD);
  await page.getByRole('button', { name: /unlock|Розблокувати/i }).click();
  await page.getByTestId(`pick-profile-${profile}`).click();
  await page.getByTestId('calories-card').waitFor({ timeout: 20000 });
  return { ctx, page, errors };
}

async function mockAiRoutes(page) {
  const item = (name, grams, kcal100, p, c, f) => ({ name, grams, per100g: { calories: kcal100, protein: p, carbs: c, fat: f, fiber: 1 }, microsPer100g: {} });
  await page.route('**/api/ai/meal-scan', (r) => r.fulfill({ json: { mealName: 'Varenyky with sour cream', items: [item('Varenyky with potato', 250, 180, 5, 32, 3.5), item('Sour cream 20%', 30, 204, 2.8, 3.2, 20)] } }));
  await page.route('**/api/ai/refine', (r) => r.fulfill({ json: { items: [item('Varenyky with potato', 125, 180, 5, 32, 3.5)] } }));
  await page.route('**/api/ai/recipe-import', (r) => r.fulfill({ json: { title: 'Holubtsi', servings: 4, sourceUrl: 'https://recipes.example.com/holubtsi', items: [item('Cabbage leaves', 400, 25, 1.3, 5.8, 0.1), item('Rice', 150, 130, 2.7, 28, 0.3), item('Ground pork', 300, 263, 17, 0, 21)] } }));
  await page.route('**/api/ai/label-ocr', (r) => r.fulfill({ json: { name: 'Kraft Dinner', brand: 'Kraft', servingSize: 100, servingUnit: 'g', calories: 370, protein: 12, carbs: 70, fat: 4, fiber: 3 } }));
}

const text = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim();
const kcalOf = async (page) => {
  const t = await text(page.getByTestId('calories-card'));
  const m = t.match(/([\d,\s  ]+)\s*(kcal|ккал)/);
  return m ? Number(m[1].replace(/[^\d]/g, '')) : NaN;
};

module.exports = { chromium, BASE, OUT, PASSWORD, results, record, check, assert, newPhone, text, kcalOf };
