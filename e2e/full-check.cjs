/*
 * End-to-end check of Forkcast's main features on emulated iPhones.
 *
 * 1. Start the app against an empty database with a household password, e.g.
 *      SYNC_ACCESS_KEY=test-pass HOUSEHOLD_MEMBERS="Alex,Sam" \
 *      TURSO_DATABASE_URL=file:/tmp/e2e.db ANTHROPIC_API_KEY=sk-ant-test npm start -- -p 3100
 * 2. node e2e/full-check.cjs            (needs the `playwright` package)
 * AI replies are simulated, so no real Claude calls are made.
 */
const path = require('path');
const { chromium, BASE, OUT, results, check, assert, newPhone, text, kcalOf } = require('./helpers.cjs');
const PHOTO = process.env.E2E_PHOTO || path.join(__dirname, 'plate.jpg');

(async () => {
  const browser = await chromium.launch();
  const { page, errors: errA } = await newPhone(browser, { profile: 'p1' });
  const A = 'Alex';

  // ---------------------------------------------------------------- Setup
  await check(A, 'guide prompt on first open', page, async () => {
    await page.getByTestId('guide-prompt-card').waitFor({ timeout: 5000 });
  });
  await check(A, 'set goals in Settings', page, async () => {
    await page.getByTestId('profile-button').click();
    await page.locator('#goals-age').fill('34');
    await page.locator('#goals-weight').fill('82');
    await page.locator('#goals-height').fill('180');
    await page.getByRole('button', { name: /Save Nutrition Goals/i }).click();
    await page.waitForTimeout(800);
    await page.getByTestId('bottom-nav').getByText('Today', { exact: true }).click();
    await page.getByTestId('calories-card').waitFor();
    const t = await text(page.getByTestId('calories-card'));
    assert(!/\/ 2,000/.test(t), 'target still 2,000: ' + t);
    return t;
  });

  // ---------------------------------------------------------------- Logging
  await check(A, 'search + quick log to Breakfast', page, async () => {
    await page.getByTestId('meal-breakfast-log').click();
    await page.getByRole('button', { name: /Quick Search/ }).first().click();
    await page.getByPlaceholder(/Search foods, brands/).click();
    await page.keyboard.type('banana');
    await page.locator('button[aria-label^="Quick log"]').first().click({ timeout: 15000 });
    await page.waitForTimeout(800);
    const close = page.getByRole('button', { name: /close food search/i });
    if (await close.count()) await close.click();
    const t = await text(page.getByTestId('meal-breakfast'));
    assert(/banana/i.test(t), 'banana not in breakfast: ' + t);
  });
  await check(A, 'typo in search is corrected (cooked rise → cooked rice) with a sound, and "search instead"', page, async () => {
    await page.getByTestId('fab-add').click();
    await page.getByRole('button', { name: /Quick Search/ }).first().click();
    await page.getByPlaceholder(/Search foods, brands/).click();
    await page.keyboard.type('cooked rise');
    const hint = page.getByTestId('search-spelling');
    await hint.waitFor({ timeout: 8000 });
    assert(/cooked rice/.test(await text(hint)), 'hint: ' + (await text(hint)));
    await page.waitForTimeout(900);
    const tones = await page.evaluate(() => window.__tones);
    assert(tones === 2, 'typo sound should play once (2 notes), got ' + tones);
    await page.locator('[role=dialog]').getByText(/Rice/).first().waitFor({ timeout: 8000 });
    await hint.getByRole('button').click();
    await hint.waitFor({ state: 'detached', timeout: 5000 });
    await page.getByRole('button', { name: /close food search/i }).click();
  });
  await check(A, 'search → choose portion → Log', page, async () => {
    await page.getByTestId('meal-breakfast-log').click();
    await page.getByRole('button', { name: /Quick Search/ }).first().click();
    await page.getByPlaceholder(/Search foods, brands/).click();
    await page.keyboard.type('oatmeal');
    await page.waitForTimeout(2500);
    await page.locator('[role=dialog] .food-search-row, [role=dialog] [data-testid^=food-row]').first().click().catch(async () => {
      // fall back: click first result title
      await page.locator('[role=dialog] button:has-text("Oat")').first().click();
    });
    await page.waitForTimeout(800);
    const logBtn = page.locator('[role=dialog] button', { hasText: /^Log Food$|^Log$/ }).first();
    await logBtn.click({ timeout: 8000 });
    await page.waitForTimeout(800);
    const close = page.getByRole('button', { name: /close food search/i });
    if (await close.count()) await close.click();
    const t = await text(page.getByTestId('meal-breakfast'));
    assert(/oat/i.test(t), 'oatmeal not logged: ' + t);
  });
  await check(A, 'barcode (Nutella) → Log to Lunch', page, async () => {
    await page.getByTestId('meal-lunch-log').click();
    await page.getByRole('button', { name: /Barcode Scan/ }).first().click();
    await page.getByPlaceholder(/Enter barcode digits/).fill('3017620422003');
    await page.getByRole('button', { name: /^Look Up$/ }).click();
    await page.getByRole('button', { name: /^Log Food$/ }).click({ timeout: 15000 });
    await page.waitForTimeout(800);
    const t = await text(page.getByTestId('meal-lunch'));
    assert(/nutella/i.test(t) && !/ 0 kcal/.test(t), 'lunch: ' + t);
  });
  await check(A, 'barcode without nutrition → label photo fills it → Save & Log', page, async () => {
    await page.getByTestId('meal-lunch-log').click();
    await page.getByRole('button', { name: /Barcode Scan/ }).first().click();
    await page.getByPlaceholder(/Enter barcode digits/).fill('0068100058925');
    await page.getByRole('button', { name: /^Look Up$/ }).click();
    const name = page.getByPlaceholder(/Whey Isolate, Greek Yogurt/);
    await name.waitFor({ timeout: 15000 });
    assert((await name.inputValue()) === 'Kraft', 'name not prefilled');
    await page.locator('input[type=file][aria-label="Upload nutrition label"], [role=dialog] input[type=file]').last().setInputFiles(PHOTO);
    await page.waitForTimeout(2000);
    const kcal = await page.locator('[role=dialog] input').evaluateAll((els) => els.map((e) => e.value).join('|'));
    assert(/370/.test(kcal), 'label values not filled: ' + kcal);
    await page.getByRole('button', { name: /Save & Log/ }).click();
    await page.waitForTimeout(1200);
    const t = await text(page.getByTestId('meal-lunch'));
    assert(/kraft/i.test(t), 'kraft not logged: ' + t);
  });
  await check(A, 'unknown barcode → add product manually', page, async () => {
    await page.getByTestId('meal-snacks-log').click();
    await page.getByRole('button', { name: /Barcode Scan/ }).first().click();
    await page.getByPlaceholder(/Enter barcode digits/).fill('0000000000017');
    await page.getByRole('button', { name: /^Look Up$/ }).click();
    const name = page.getByPlaceholder(/Whey Isolate, Greek Yogurt/);
    await name.waitFor({ timeout: 15000 });
    await name.fill('Homemade granola bar');
    const nums = page.locator('[role=dialog] input[inputmode=decimal], [role=dialog] input[type=number]');
    // calories, protein fields: fill by label
    await page.locator('#calories').fill('180');
    await page.locator('#protein').fill('5');
    await page.getByRole('button', { name: /Save & Log/ }).click();
    await page.waitForTimeout(1200);
    const t = await text(page.getByTestId('meal-snacks'));
    assert(/granola/i.test(t), 'granola not logged: ' + t + ' (inputs ' + (await nums.count()) + ')');
  });
  await check(A, 'AI photo + extra label photo + note (chips) → review → refine → Confirm & Log', page, async () => {
    await page.getByTestId('meal-dinner-log').click();
    await page.getByRole('button', { name: /AI Meal Scan/ }).first().click();
    await page.locator('input[type=file]').last().setInputFiles(PHOTO);
    await page.getByTestId('add-extra-photo').locator('input[type=file]').setInputFiles(PHOTO);
    await page.getByRole('button', { name: /Remove extra photo 1/ }).waitFor();
    await page.getByTestId('meal-context-chips').getByText('Half portion').click();
    const scanReq = page.waitForRequest((r) => r.url().includes('/api/ai/meal-scan') && /"extraImages"/.test(r.postData() || ''));
    await page.getByRole('button', { name: /Analyze photo/ }).click();
    const sent = JSON.parse((await scanReq).postData());
    assert(sent.extraImages?.length === 1 && /^data:image\//.test(sent.extraImages[0]) && /^data:image\//.test(sent.imageDataUrl), 'extra photo not sent');
    await page.getByText('Varenyky with potato').first().waitFor({ timeout: 10000 });
    await page.getByPlaceholder(/remove the cheese/).fill('only half the varenyky, no sour cream');
    await page.getByRole('button', { name: /^Refine$/ }).click();
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: /Confirm & Log/ }).click();
    await page.waitForTimeout(1200);
    const t = await text(page.getByTestId('meal-dinner'));
    assert(/varenyky/i.test(t) && !/sour cream/i.test(t), 'dinner: ' + t);
  });
  await check(A, 'AI describe (no photo)', page, async () => {
    await page.getByTestId('meal-dinner-log').click();
    await page.getByRole('button', { name: /AI Meal Scan/ }).first().click();
    await page.getByText('Describe Meal', { exact: true }).click();
    await page.getByPlaceholder(/Describe your meal/).fill('2 varenyky with sour cream');
    await page.getByRole('button', { name: /Analyze Meal/ }).click();
    await page.getByRole('button', { name: /Confirm & Log/ }).click({ timeout: 10000 });
    await page.waitForTimeout(1000);
    const t = await text(page.getByTestId('meal-dinner'));
    assert(/sour cream/i.test(t), 'dinner: ' + t);
  });
  await check(A, 'recalculate a logged meal with a label photo → Save changes → Undo', page, async () => {
    const before = await text(page.getByTestId('meal-dinner'));
    assert(/sour cream/i.test(before), 'expected sour cream in dinner first: ' + before);
    await page.getByTestId('meal-dinner-recheck').click();
    await page.getByTestId('recheck-banner').waitFor();
    await page.getByTestId('refine-add-photo').locator('input[type=file]').setInputFiles(PHOTO);
    await page.getByTestId('refine-photos').waitFor();
    const req = page.waitForRequest((r) => r.url().includes('/api/ai/refine'));
    await page.getByRole('button', { name: /^Refine$/ }).click();
    const sent = JSON.parse((await req).postData());
    assert(sent.images?.length === 1 && sent.items.length >= 2, 'refine request: ' + JSON.stringify({ images: sent.images?.length, items: sent.items.length }));
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: /Save changes/ }).click();
    await page.waitForTimeout(1000);
    const after = await text(page.getByTestId('meal-dinner'));
    assert(!/sour cream/i.test(after) && /varenyky/i.test(after), 'not replaced: ' + after);
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.waitForTimeout(1000);
    const restored = await text(page.getByTestId('meal-dinner'));
    assert(/sour cream/i.test(restored), 'undo did not restore: ' + restored);
  });
  await check(A, 'AI photo logged as one meal (toggle) with the dish name', page, async () => {
    await page.getByTestId('meal-snacks-log').click();
    await page.getByRole('button', { name: /AI Meal Scan/ }).first().click();
    await page.locator('input[type=file]').last().setInputFiles(PHOTO);
    await page.getByRole('button', { name: /Analyze photo/ }).click();
    await page.getByTestId('log-as-one').waitFor({ timeout: 10000 });
    await page.getByRole('switch', { name: 'Log as one meal' }).check();
    await page.getByRole('button', { name: /Confirm & Log/ }).click();
    await page.waitForTimeout(1000);
    const t = await text(page.getByTestId('meal-snacks'));
    // 250 g varenyky (450 kcal) + 30 g sour cream (61 kcal) = one 511 kcal entry.
    assert(/Varenyky with sour cream/.test(t) && /511/.test(t) && /280 g/.test(t), 'snacks: ' + t);
    // Turn the remembered setting back off and remove the test meal.
    await page.getByTestId('meal-snacks').getByText('Varenyky with sour cream').click();
    await page.getByTestId('edit-entry-delete').click();
    await page.waitForTimeout(500);
    await page.evaluate(() => localStorage.setItem('forkcast-ai-log-as-one', '0'));
    await page.reload();
    await page.getByTestId('calories-card').waitFor();
  });
  await check(A, 'quick add to Snacks', page, async () => {
    await page.getByTestId('meal-snacks-log').click();
    await page.getByRole('button', { name: /Quick Add Macros/ }).first().click();
    await page.getByLabel('Description').fill('Chocolate bar');
    await page.getByRole('spinbutton', { name: 'Calories', exact: true }).fill('240');
    await page.getByRole('button', { name: /Log Quick Add|Confirm & Log/ }).click();
    await page.waitForTimeout(800);
    assert(/chocolate/i.test(await text(page.getByTestId('meal-snacks'))), 'no chocolate');
  });
  await check(A, 'recent food one-tap from + menu', page, async () => {
    const before = await kcalOf(page);
    await page.getByTestId('fab-add').click();
    await page.getByTestId('dock-recents').locator('button').first().click();
    await page.waitForTimeout(1000);
    const after = await kcalOf(page);
    assert(after > before, `kcal ${before} -> ${after}`);
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.waitForTimeout(800);
    assert((await kcalOf(page)) === before, 'undo did not restore');
  });
  await check(A, 'edit amount recalculates calories', page, async () => {
    const before = await kcalOf(page);
    await page.getByTestId('meal-snacks').getByText('Chocolate bar').click();
    const dlg = page.getByTestId('edit-log-entry-drawer');
    await dlg.waitFor();
    await dlg.getByLabel(/portion amount/i).fill('2');
    await dlg.getByRole('button', { name: /Save Changes/ }).click();
    await page.waitForTimeout(1000);
    const after = await kcalOf(page);
    assert(after === before + 240, `expected +240: ${before} -> ${after}`);
  });
  await check(A, 'delete + undo', page, async () => {
    const before = await kcalOf(page);
    await page.getByTestId('meal-snacks').getByText('Chocolate bar').click();
    await page.getByTestId('edit-entry-delete').click();
    await page.waitForTimeout(600);
    assert((await kcalOf(page)) < before, 'not deleted');
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.waitForTimeout(800);
    assert((await kcalOf(page)) === before, 'undo failed');
  });
  await check(A, 'macros card toggles to "left"', page, async () => {
    await page.getByTestId('macros-toggle').click();
    assert(/left|over/.test(await text(page.getByTestId('macros-card'))), 'no left text');
    await page.getByTestId('macros-toggle').click();
  });

  await require('./full-check-part2.cjs')({ browser, page, errA });

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) {
    console.log('Failed:');
    for (const f of failed) console.log(`  [${f.area}] ${f.name}: ${f.detail}`);
  }
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('Fatal:', e);
  process.exit(1);
});
