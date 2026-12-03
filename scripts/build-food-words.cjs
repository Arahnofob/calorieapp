#!/usr/bin/env node
/**
 * Builds src/lib/foods/food-words.json for search spelling correction.
 *  - "targets": words from the catalog's reference foods (CNF, USDA SR Legacy,
 *    FNDDS, Foundation, curated dishes) with how often they appear; a typo is
 *    corrected towards these ("rise" -> "rice").
 *  - "known": other words common in product names (50+ products, e.g.
 *    "risotto", "kombucha"); they are never corrected.
 * Usage: node scripts/build-food-words.cjs <unzipped catalog.db>
 */
const { createClient } = require('@libsql/client');
const fs = require('fs');
const path = require('path');

const words = (text) =>
  String(text ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z]{3,}/g) ?? [];

(async () => {
  const dbPath = process.argv[2];
  if (!dbPath) throw new Error('usage: build-food-words.cjs <catalog.db>');
  const c = createClient({ url: 'file:' + dbPath });

  const ref = new Map();
  const refRows = await c.execute(
    "SELECT name, aliases FROM foods WHERE source IN ('cnf','usda_sr_legacy','usda_fndds','usda_foundation','curated_global-dishes','curated_asian-dishes')"
  );
  for (const row of refRows.rows) for (const w of words(`${row.name} ${row.aliases ?? ''}`)) ref.set(w, (ref.get(w) ?? 0) + 1);

  const names = new Map();
  const allRows = await c.execute('SELECT name FROM foods');
  for (const row of allRows.rows) for (const w of new Set(words(row.name))) names.set(w, (names.get(w) ?? 0) + 1);

  const targets = [...ref.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  const known = [...names.entries()].filter(([w, n]) => n >= 50 && !ref.has(w)).map(([w]) => w).sort();

  const out = path.join(__dirname, '..', 'src', 'lib', 'foods', 'food-words.json');
  fs.writeFileSync(out, JSON.stringify({ targets, known }));
  console.log(`targets ${targets.length}, known ${known.length}, ${fs.statSync(out).size} bytes -> ${out}`);
})();
