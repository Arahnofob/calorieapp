<p align="center"><img src="public/icons/icon-192.png" width="96" alt="Forkcast icon"></p>

# Forkcast

*Fork + forecast*: a private calorie and macro tracker for our household,
installed on our iPhones as a home-screen web app. Log what's on your fork,
see where your weight trend is heading.

- **Two people, one app**: each person has their own diary, goals and weight;
  custom foods, scanned products and recipes are shared. The dashboard shows
  the other person's day.
- **Barcode scanning** with the phone camera, with ~130,000 built-in foods
  (including Health Canada's Canadian Nutrient File and Canadian grocery
  products) plus live Open Food Facts lookups. Canadian products rank first.
- **Photo + description logging**: snap your plate, add a note like "half
  portion, cooked in butter", and Claude estimates each ingredient's grams and
  calories. You review and adjust before saving.
- Macros, weight trends with an adaptive TDEE, recipes, and metric units (kg, g,
  kcal).
- A clean, light Today screen: calories, macros, and Breakfast / Lunch /
  Dinner / Snacks cards with a Log button each; tabs for Today, Progress and
  Recipes, and a round + button.
- Calories burned from Apple Health (active and resting energy), sent by an
  iPhone Shortcut on a schedule: Settings → Sync & AI.
- Six colour palettes (Sky, Citrus, Fresh, Berry, Lagoon, Graphite), each in
  light and dark: Settings → Data & Theme.
- **Monthly body measurements** (waist, hips, chest, neck, upper arm, thigh,
  calf, in cm), with a reminder card once a month and progress in Trends.
- **English and Ukrainian**, switchable per phone (Settings → Data & Theme, or
  on the "Who is using this phone?" screen). Claude names foods in the chosen
  language.
- **Built-in quick guide** at `/guide`, linked from the dashboard and Settings.
- **Achievements** (19 badges from your own data: streaks, full days,
  on-target days, weigh-ins, measurements) on the Progress tab, with a small
  banner when you earn one.
- **Evening reminders** (optional, Settings → Reminders): at most one push
  notification a day, only when nothing is logged yet, plus a Sunday nudge to
  weigh in or measure when those are due. Sent by a daily Vercel Cron job
  (`vercel.json`); push keys are created automatically.
- **Faster logging**: "Copy yesterday" on empty meals and one-tap recent foods
  in the + menu.

**Setting it up?** Follow [SETUP.md](SETUP.md) (about 30 minutes, free hosting).

## How it works

| Part | Technology |
|---|---|
| App | Next.js web app (PWA), works offline and syncs when online |
| Shared data | Turso (hosted SQLite), one row scope per person + a shared scope |
| Photo AI | Claude via the Anthropic SDK (default model: Claude Haiku 5.5) |
| Hosting | Vercel |

The household password (`SYNC_ACCESS_KEY`) protects the data and the AI
endpoints; on Vercel the app refuses to share data until it is set.

## Development

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests (Vitest)
npx tsc --noEmit   # type check
```

Copy `.env.example` to `.env.local` for local settings. Without
`TURSO_DATABASE_URL`, local runs use a SQLite file (`opencalory.db`).

Household code lives in `src/lib/household/` and `src/components/household/`;
the Claude integration is `src/lib/ai/claude.ts`. Translations are in
`src/lib/i18n/uk.ts` (English text → Ukrainian); add a line there when a new
English label should be translated. Measurements are in `src/lib/measurements/`
and the guide text in `src/lib/guide/content.ts`.

## Credits

Built on [openCalory](https://github.com/NathanP278/openCalory) by the
openCalory contributors (MIT license, see [LICENSE](LICENSE)). The original
README, with full technical documentation, is in
[docs/UPSTREAM-README.md](docs/UPSTREAM-README.md). Food data sources and their
licenses are listed in [DATA_LICENSES.md](DATA_LICENSES.md).
