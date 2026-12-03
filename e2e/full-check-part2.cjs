const fs = require('fs');
const { BASE, OUT, PASSWORD, check, assert, newPhone, text, kcalOf } = require('./helpers.cjs');

module.exports = async function part2({ browser, page, errA }) {
  const A = 'Alex';
  const nav = (name) => page.getByTestId('bottom-nav').getByText(name, { exact: true }).click();

  // ---------------------------------------------------------------- Copy & Diary removal
  await check(A, 'copy yesterday\'s breakfast onto the next day from Today, then undo', page, async () => {
    const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
    await page.getByTestId('week-strip').getByRole('button', { name: tomorrow }).click();
    await page.getByTestId('meal-breakfast-copy').click();
    await page.waitForTimeout(800);
    const copied = await text(page.getByTestId('meal-breakfast'));
    assert(/oat|banana/i.test(copied), 'not copied: ' + copied);
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.waitForTimeout(800);
    assert(!/oat|banana/i.test(await text(page.getByTestId('meal-breakfast'))), 'undo did not remove the copy');
    await page.goto(BASE + '/');
    await page.getByTestId('calories-card').waitFor();
  });
  await check(A, 'no Diary tab; old /log links open Today', page, async () => {
    assert(!/Diary/.test(await text(page.getByTestId('bottom-nav'))), 'Diary still in nav');
    await page.goto(BASE + '/log');
    await page.getByTestId('calories-card').waitFor({ timeout: 10000 });
    assert(new URL(page.url()).pathname === '/', 'not redirected: ' + page.url());
  });

  // ---------------------------------------------------------------- Burned calories
  await check(A, 'burned calories from the Apple Health Shortcut show on Today and in Settings', page, async () => {
    // Use the phone's own time zone, as the real Shortcut does (avoids a date mismatch around midnight).
    const tz = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    const res = await page.request.post(`${BASE}/api/activity?profile=p1&tz=${encodeURIComponent(tz)}`, {
      headers: { authorization: `Bearer ${PASSWORD}`, 'content-type': 'application/json' },
      data: { activeKcal: '412,5', restingKcal: 1650 },
    });
    assert(res.ok(), 'shortcut POST failed: ' + res.status());
    await page.reload();
    const burned = page.getByTestId('burned-calories');
    await burned.waitFor({ timeout: 10000 });
    const t = await text(burned);
    assert(/Burned 2,063 kcal/.test(t) && /active 413/.test(t), 'burned row: ' + t);
    await page.getByTestId('profile-button').click();
    await page.getByText('Sync & AI', { exact: true }).first().click();
    const status = await text(page.getByTestId('burned-status'));
    assert(/Connected/.test(status) && /413/.test(status), 'settings status: ' + status);
    await nav('Today');
    return t;
  });
  await check(A, 'add calories burned by hand (on top of Apple Health), then remove', page, async () => {
    await page.getByTestId('burned-calories').click();
    await page.getByTestId('burned-drawer').waitFor();
    await page.locator('#manual-burned').fill('250');
    await page.getByRole('button', { name: /^Save$/ }).click();
    await page.getByTestId('burned-drawer').waitFor({ state: 'detached' });
    await page.waitForTimeout(800);
    let t = await text(page.getByTestId('burned-calories'));
    assert(/Burned 2,313 kcal/.test(t) && /added 250/.test(t), 'after add: ' + t);
    await page.getByTestId('burned-calories').click();
    await page.getByRole('button', { name: /^Remove$/ }).click();
    await page.getByTestId('burned-drawer').waitFor({ state: 'detached' });
    await page.waitForTimeout(800);
    t = await text(page.getByTestId('burned-calories'));
    assert(/Burned 2,063 kcal/.test(t) && !/added/.test(t), 'after remove: ' + t);
  });

  // ---------------------------------------------------------------- Recipes & custom food
  await check(A, 'create a recipe and log a serving', page, async () => {
    await nav('Recipes');
    await page.getByRole('button', { name: /New Recipe/ }).first().click();
    await page.getByPlaceholder(/Recipe title/).fill('Borscht');
    const ing = async (n, g, kcal) => {
      await page.getByLabel('Ingredient name', { exact: true }).fill(n);
      await page.getByLabel('Ingredient weight (g)').fill(String(g));
      await page.getByLabel('Ingredient calories (kcal)').fill(String(kcal));
      await page.getByRole('button', { name: /^Add Ingredient$/ }).click();
    };
    await ing('Beet', 300, 129);
    await ing('Potato', 300, 231);
    await page.getByRole('button', { name: /^Save Recipe$/ }).click();
    await page.waitForTimeout(800);
    await page.getByText('Borscht').first().waitFor();
    // 300 g beet at 129 kcal + 300 g potato at 231 kcal = 360 kcal per serving.
    const recipesText = await text(page.locator('body'));
    assert(/360\s*kcal/.test(recipesText), 'recipe kcal wrong: ' + recipesText.slice(0, 300));
    await page.getByRole('button', { name: /^Log Borscht$|^Log$/ }).first().click();
    await page.getByRole('button', { name: /^Log Recipe$/ }).click();
    await page.waitForTimeout(800);
    await nav('Today');
    await page.getByText('Borscht').first().waitFor({ timeout: 5000 });
  });
  await check(A, 'import a recipe from a web link (AI) and keep the link', page, async () => {
    await nav('Recipes');
    await page.getByRole('button', { name: /New Recipe/ }).first().click();
    await page.locator('#recipe-import-url').fill('https://recipes.example.com/holubtsi');
    await page.getByTestId('recipe-import').getByRole('button', { name: /^Import$/ }).click();
    await page.getByTestId('recipe-import-note').waitFor({ timeout: 8000 });
    const dlg = await text(page.locator('[role=dialog]').last());
    assert(/Cabbage leaves/.test(dlg) && /Ground pork/.test(dlg), 'ingredients not added');
    assert((await page.locator('#recipe-title').inputValue()) === 'Holubtsi', 'title not filled');
    assert((await page.locator('#recipe-servings').inputValue()) === '4', 'servings not filled');
    await page.getByRole('button', { name: /^Save Recipe$/ }).click();
    await page.waitForTimeout(800);
    const link = page.getByRole('link', { name: 'Original recipe: Holubtsi' });
    assert((await link.getAttribute('href')) === 'https://recipes.example.com/holubtsi', 'source link missing');
  });
  await check(A, 'create a custom food and find it in search', page, async () => {
    await nav('Recipes');
    await page.getByRole('tab', { name: /^Custom Foods/ }).click();
    await page.getByRole('button', { name: /Create Custom Food|New Custom Food|New Food/ }).first().click();
    await page.getByPlaceholder(/Homemade Granola, Whey Isolate/).fill('Grandma syrnyky');
    await page.locator('#custom-food-calories').fill('220');
    await page.locator('#custom-food-protein').fill('14');
    await page.getByRole('button', { name: /^Save Food$/ }).click();
    await page.waitForTimeout(800);
    await nav('Today');
    await page.getByTestId('fab-add').click();
    await page.getByRole('button', { name: /Quick Search/ }).first().click();
    await page.getByPlaceholder(/Search foods, brands/).click();
    await page.keyboard.type('syrnyky');
    await page.locator('[role=dialog]').getByText('Grandma syrnyky').first().waitFor({ timeout: 8000 });
    await page.getByRole('button', { name: /close food search/i }).click();
  });

  // ---------------------------------------------------------------- Body
  await check(A, 'weigh-in and edit it', page, async () => {
    await page.getByTestId('fab-add').click();
    await page.getByRole('button', { name: /Log Weigh-In/ }).click();
    await page.locator('[data-testid=weigh-in-drawer] input').first().fill('81.6');
    await page.getByRole('button', { name: /Save Weigh-In/ }).click();
    await page.waitForTimeout(800);
    await nav('Progress');
    await page.getByText('Weight History').scrollIntoViewIfNeeded();
    assert(/81\.6/.test(await text(page.locator('body'))), 'weight not shown');
  });
  await check(A, 'monthly measurements: log, see on Progress', page, async () => {
    await page.getByTestId('measurements-add').click();
    await page.getByTestId('measure-waist').fill('88,5');
    await page.getByTestId('measure-hips').fill('101');
    await page.getByTestId('measurements-save').click();
    await page.waitForTimeout(800);
    const t = await text(page.getByTestId('measurements-section'));
    assert(/88[.,]5/.test(t) && /101/.test(t), t);
  });
  await check(A, 'Progress is short: weight and measurements first, no heavy summary cards', page, async () => {
    const body = await text(page.locator('main'));
    assert(!/Weekly Calorie Bank|Macro Split|Density/i.test(body), 'heavy cards still there');
    assert((await page.getByRole('button', { name: /^\+?\s*Weigh In$/ }).count()) === 0, 'duplicate Weigh In button');
    await page.getByTestId('progress-weight').waitFor();
    const details = page.getByTestId('nutrition-details');
    assert(!(await details.evaluate((d) => d.open)), 'nutrition details should start folded');
    await details.locator('summary').click();
    assert(await details.evaluate((d) => d.open), 'nutrition details did not open');
    await details.locator('summary').click();
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    assert(height < 2600, 'page still long: ' + height + 'px');
    return height + 'px tall';
  });
  await check(A, 'achievements live in Settings (folded) and count earned badges', page, async () => {
    await nav('Settings');
    const section = page.getByTestId('achievements-section');
    await section.waitFor();
    await section.locator('summary').click();
    await page.getByTestId('achievement-first_log').waitFor();
    const count = await text(page.getByTestId('achievements-count'));
    const earned = Number(count.split('/')[0]);
    assert(earned >= 5, 'earned ' + count);
    await nav('Today');
    return count;
  });

  // ---------------------------------------------------------------- Household
  const B = 'Sam';
  const sam = await newPhone(browser, { profile: 'p2' });
  await check(B, 'own diary is empty; partner card shows Alex', sam.page, async () => {
    assert((await kcalOf(sam.page)) === 0, 'Sam has calories');
    const card = sam.page.getByTestId('partner-day-card');
    await card.waitFor({ timeout: 8000 });
    assert(/Alex's day/.test(await text(card)), await text(card));
    await sam.page.waitForTimeout(1000);
    assert((await sam.page.getByTestId('burned-calories').count()) === 0, "Sam sees Alex's burned calories");
  });
  await check(B, 'add calories burned by hand without Apple Health', sam.page, async () => {
    await sam.page.getByTestId('add-burned').click();
    await sam.page.locator('#manual-burned').fill('180');
    await sam.page.getByRole('button', { name: /^Save$/ }).click();
    await sam.page.getByTestId('burned-drawer').waitFor({ state: 'detached' });
    await sam.page.waitForTimeout(800);
    const t = await text(sam.page.getByTestId('burned-calories'));
    assert(/Burned 180 kcal/.test(t) && /added 180/.test(t), 'sam burned: ' + t);
  });
  await check(B, 'shared recipe and custom food are visible', sam.page, async () => {
    await sam.page.getByTestId('bottom-nav').getByText('Recipes', { exact: true }).click();
    await sam.page.getByText('Borscht').first().waitFor({ timeout: 8000 });
  });
  await check(B, 'logging offline syncs when back online', sam.page, async () => {
    await sam.page.getByTestId('bottom-nav').getByText('Today', { exact: true }).click();
    await sam.ctx.setOffline(true);
    await sam.page.getByTestId('meal-lunch-log').click();
    await sam.page.getByRole('button', { name: /Quick Add Macros/ }).first().click();
    await sam.page.getByLabel('Description').fill('Offline apple');
    await sam.page.getByRole('spinbutton', { name: 'Calories', exact: true }).fill('95');
    await sam.page.getByRole('button', { name: /Log Quick Add/ }).click();
    await sam.page.waitForTimeout(800);
    assert(/Offline apple/.test(await text(sam.page.getByTestId('meal-lunch'))), 'not logged offline');
    await sam.ctx.setOffline(false);
    await sam.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await sam.page.waitForTimeout(3000);
    const res = await sam.page.evaluate(async () => (await fetch('/api/db/sync', { headers: { 'x-household-profile': 'p2' } })).json());
    assert(res.tables.foodLogs.some((l) => l.name === 'Offline apple'), 'not synced to server');
  });
  await check(B, 'switch person from the profile chip in Settings', sam.page, async () => {
    await sam.page.getByTestId('profile-button').click();
    await sam.page.getByTestId('household-card').getByText('Alex').click();
    await sam.page.getByTestId('calories-card').waitFor({ timeout: 15000 });
    assert((await kcalOf(sam.page)) > 0, 'Alex data not shown after switch');
  });
  await check(A, 'wiping the phone restores everything from the server', page, async () => {
    const before = await (async () => { await nav('Today'); await page.waitForTimeout(500); return kcalOf(page); })();
    await page.evaluate(() => new Promise((r) => { const d = indexedDB.deleteDatabase('openCaloryDB_p1'); d.onsuccess = d.onerror = d.onblocked = () => r(); }));
    await page.reload();
    await page.getByTestId('calories-card').waitFor();
    await page.waitForTimeout(3000);
    assert((await kcalOf(page)) === before, `before ${before}, after ${await kcalOf(page)}`);
  });

  // ---------------------------------------------------------------- Settings & languages
  await check(A, 'palette and dark theme switch', page, async () => {
    await page.getByTestId('profile-button').click();
    await page.getByText('Data & Theme').click();
    await page.getByTestId('palette-citrus').click();
    assert(await page.evaluate(() => document.documentElement.classList.contains('palette-citrus')), 'no citrus');
    await page.getByTestId('palette-sky').click();
  });
  await check(A, 'Style switch: Paper and Mono change Today, remembered after reload, back to Classic', page, async () => {
    await page.getByTestId('style-mono').click();
    assert(await page.evaluate(() => document.documentElement.classList.contains('style-mono')), 'no mono class');
    await nav('Today');
    await page.locator('[data-testid=calories-card][data-style=mono]').waitFor({ timeout: 8000 });
    await page.reload();
    await page.locator('[data-testid=calories-card][data-style=mono]').waitFor({ timeout: 15000 });
    // A meal is one line; tapping it shows its foods.
    const toggle = page.getByTestId('meal-dinner-toggle');
    await toggle.click();
    assert(/Varenyky/i.test(await text(page.getByTestId('meal-dinner'))), 'mono meal did not open');
    await page.getByTestId('profile-button').click();
    await page.getByText('Data & Theme').click();
    await page.getByTestId('style-paper').click();
    await nav('Today');
    await page.locator('[data-testid=calories-card][data-style=paper]').waitFor({ timeout: 8000 });
    assert(/Eaten [\d,]+ of [\d,]+ kcal/.test(await text(page.getByTestId('calories-card'))), 'paper calories text');
    await page.getByTestId('profile-button').click();
    await page.getByText('Data & Theme').click();
    await page.getByTestId('style-classic').click();
    assert(!(await page.evaluate(() => /style-/.test(document.documentElement.className))), 'classic not restored');
  });
  await check(A, 'backup export downloads JSON with data', page, async () => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.getByRole('button', { name: /^Export Backup$/ }).click()]);
    const file = `${OUT}/backup.json`;
    await dl.saveAs(file);
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert(json.version === 2 && json.tables.foodLogs.length > 0 && json.tables.bodyMeasurements.length === 1, 'backup content');
  });
  await check(A, 'Ukrainian language: Today, guide and dates', page, async () => {
    await page.getByTestId('lang-uk').click();
    await page.getByTestId('calories-card').waitFor({ timeout: 15000 }).catch(() => {});
    await page.goto(BASE + '/');
    await page.getByTestId('calories-card').waitFor();
    const t = await text(page.locator('body'));
    assert(/Калорії/.test(t) && /Сніданок/.test(t) && /Сьогодні/.test(t), t.slice(0, 200));
    await page.goto(BASE + '/guide');
    await page.getByText('Тут ваші калорії').waitFor();
    await page.evaluate(() => localStorage.setItem('forkcast-lang', 'en'));
  });
  await check(A, 'reminders card + push key endpoint', page, async () => {
    await page.goto(BASE + '/settings');
    await page.getByTestId('reminders-card').waitFor();
    const key = await page.evaluate(async () => (await fetch('/api/push/key')).json());
    assert(typeof key.publicKey === 'string' && key.publicKey.length > 40, 'no key');
  });
  await check(A, 'AI connection test reports a clear error with a fake key', page, async () => {
    await page.getByText('Sync & AI').click();
    await page.getByRole('button', { name: /Test AI Connection/ }).click();
    const card = page.locator('section', { hasText: 'AI Meal & Label Scanning' }).first();
    await card.getByText(/Unreachable|Reachable/).first().waitFor({ timeout: 30000 });
    const t = await text(card);
    assert(!/sk-ant-/.test(t), 'API key leaked in UI');
    return t.match(/Claude[^.]*\./)?.[0] || 'shows status';
  });

  // ---------------------------------------------------------------- Server & security
  await check('Server', 'API rejects requests without the password', null, async () => {
    for (const p of ['/api/db/sync', '/api/household', '/api/push/key', '/api/ai/health', '/api/activity?date=2026-12-01', '/api/household/day?profile=p1&date=2026-12-01', '/api/usda/foods/search?query=egg', '/api/off/search?q=egg']) {
      const r = await fetch(BASE + p);
      assert(r.status === 401, `${p} -> ${r.status}`);
    }
    const cron = await fetch(BASE + '/api/cron/reminders');
    assert(cron.status === 401, 'cron open');
  });
  await check('Server', 'food search without the password: offline catalog only, no online databases', null, async () => {
    const r = await fetch(BASE + '/api/foods/search?q=egg&online=1');
    const j = await r.json();
    assert(r.ok && j.items.length > 0, 'catalog search broken');
    assert(JSON.stringify(j.providersUsed) === '["catalog"]', 'online databases used without password: ' + JSON.stringify(j.providersUsed));
  });
  await check('Server', 'security headers on pages and API', null, async () => {
    for (const p of ['/', '/api/foods/search?q=egg']) {
      const h = (await fetch(BASE + p)).headers;
      const csp = h.get('content-security-policy') || '';
      assert(/frame-ancestors 'none'/.test(csp) && /default-src 'self'/.test(csp), p + ' CSP: ' + csp);
      assert(h.get('x-frame-options') === 'DENY', p + ' x-frame-options');
      assert(h.get('x-content-type-options') === 'nosniff', p + ' nosniff');
      assert(/camera=\(self\)/.test(h.get('permissions-policy') || ''), p + ' permissions-policy');
    }
  });
  await check('Server', 'wrong passwords lock out that address after 10 tries (other phones unaffected)', null, async () => {
    const attempt = (pass, ip) =>
      fetch(BASE + '/api/auth/sync-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
        body: JSON.stringify({ passphrase: pass }),
      });
    for (let i = 0; i < 10; i++) assert((await attempt('guess' + i, '203.0.113.77')).status === 401, 'expected 401');
    const locked = await attempt(PASSWORD, '203.0.113.77');
    assert(locked.status === 429, 'not locked: ' + locked.status);
    const other = await attempt(PASSWORD, '198.51.100.20');
    assert(other.status === 200, 'other address blocked: ' + other.status);
    return (await locked.json()).error;
  });
  await check('Server', 'daily reminder job runs', null, async () => {
    const r = await fetch(BASE + '/api/cron/reminders', { headers: { 'user-agent': 'vercel-cron/1.0' } });
    const j = await r.json();
    assert(r.ok && j.ok, JSON.stringify(j));
    return JSON.stringify(j);
  });
  await check('Server', 'manifest and icons', null, async () => {
    const m = await (await fetch(BASE + '/manifest.webmanifest')).json();
    assert(m.name === 'Forkcast', m.name);
    for (const i of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']) {
      assert((await fetch(BASE + i)).status === 200, i);
    }
  });

  // ---------------------------------------------------------------- Desktop & errors
  await check('Desktop', 'Today renders at laptop width', null, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const p = await ctx.newPage();
    await p.goto(BASE + '/');
    await p.getByLabel(/sync access passphrase/i).fill(process.env.E2E_PASSWORD || 'test-pass');
    await p.getByRole('button', { name: /unlock/i }).click();
    await p.getByTestId('pick-profile-p1').click();
    await p.getByTestId('calories-card').waitFor({ timeout: 20000 });
    await p.screenshot({ path: `${OUT}/desktop-today.png` });
    await ctx.close();
  });
  await check('All', 'no JavaScript errors on either phone', null, async () => {
    const all = [...errA, ...sam.errors];
    assert(all.length === 0, all.slice(0, 3).join(' | '));
  });
};
