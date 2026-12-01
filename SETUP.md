# Setting up Forkcast

This guide gets the app running on the internet for free and onto both iPhones.
It takes about 30 minutes. You will create three accounts, copy a few keys into
one settings page, and press Deploy.

| Service | What it does | Cost |
|---|---|---|
| **Turso** | Stores your diaries so both phones see the same data | Free |
| **Anthropic** | Claude reads food photos and descriptions | Pay as you go: about 3–4¢ per photo (Claude Sonnet 5.5), well under 1¢ for text tasks (Claude Haiku 5.5) |
| **Vercel** | Runs the app at a web address | Free (Hobby plan) |

Barcode scanning and food search are always free. Only photo/description
scans use Claude.

---

## Step 0: Get the code onto the `main` branch

Vercel deploys the `main` branch of `arahnofob/calorieapp`. This is already
done: the work is merged into `main`, and `main` is the repository's default
branch (GitHub → Settings → General → Default branch).

## Step 1: Database (Turso)

1. Go to <https://turso.tech> and sign up (signing in with GitHub is easiest).
2. Create a new database. Name it `calorieapp` and pick the location closest
   to you.
3. Open the database and copy its **URL**. It starts with `libsql://`.
4. Create a **token** for the database with **Read & Write** access and copy it.
   It's a long string; this is your `TURSO_AUTH_TOKEN`. Pick **Never** expires if
   offered; with a 1-year token, add a calendar reminder to replace it in Vercel
   before it runs out.

Keep both values in a note for Step 3.

## Step 2: Claude API key (Anthropic)

1. Go to <https://console.anthropic.com> and sign up.
2. Add a payment method and buy a small amount of credit ($5 lasts a very long
   time for two people on Claude Haiku 5.5).
3. **Set a monthly spend limit** in the console's limits settings, for example
   $5/month. This caps the cost even if something goes wrong.
4. Open (or create) a **workspace** in the console and create the **API key
   inside it**. Copy it right away (it starts with `sk-ant-`); you only see it
   once. A key made at the organization level, outside any workspace, also
   works if you add `ANTHROPIC_WORKSPACE_ID` (the workspace's `wrkspc_…` ID) in
   Vercel.

## Step 3: Put the app online (Vercel)

1. Go to <https://vercel.com/new> and sign up with your GitHub account. Use the
   normal Vercel dashboard, not **v0** (v0.app is Vercel's AI app builder and
   can change your code).
2. Choose **Add New → Project** and import the `calorieapp` repository.
   (If you don't see it, allow Vercel to access the repository in GitHub.)
3. Before pressing Deploy, open **Environment Variables** and add:

   | Name | Type | Value |
   |---|---|---|
   | `SYNC_ACCESS_KEY` | Secret | A household password you make up and both type once per phone. Make it long, e.g. four random words: `maple-river-lantern-pebble`. Vercel won't show it again, so save it in a password manager. |
   | `HOUSEHOLD_MEMBERS` | Config | Your two names separated by a comma, e.g. `Anna,Max`. Keep the order fixed afterwards. |
   | `TURSO_DATABASE_URL` | Config | The `libsql://…` URL from Step 1 |
   | `TURSO_AUTH_TOKEN` | Secret | The token from Step 1 |
   | `ANTHROPIC_API_KEY` | Secret | The `sk-ant-…` key from Step 2 |

   Set **Environments** to Production. Vercel may flag `TURSO_DATABASE_URL` as
   "Needs Attention" because of its name; that's harmless.

   Optional extras:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_APP_NAME` | Name under the home-screen icon (default `Forkcast`) |
   | `ANTHROPIC_VISION_MODEL` | Model for photos (meal photos, labels, refining a scanned meal). Default `claude-sonnet-5-5`; `claude-opus-5-5` is more accurate still (~7¢ a photo), `claude-haiku-5-5` the cheapest. |
   | `ANTHROPIC_VISION_EFFORT` | `low`, `medium` (default) or `high`: how much the photo model thinks. |
   | `ANTHROPIC_MODEL` | Model for text tasks (recipe import, meal ideas). Default `claude-haiku-5-5`. |
   | `USDA_API_KEY` | A free key from <https://fdc.nal.usda.gov/api-key-signup.html> for more online food search results |
   | `HOUSEHOLD_TIMEZONE` | Default `America/Toronto`; e.g. `America/Vancouver` |

4. Press **Deploy** and wait a couple of minutes. Vercel gives you an address
   like `https://calorieapp-xyz.vercel.app`.

> If you change a variable later, redeploy (Deployments → ⋯ → Redeploy) for it
> to take effect. If the Deployments page says "No Production Deployment", check
> Settings → Git shows the repository connected, then use ⋯ → Create Deployment
> with the branch `main`. Every later push to `main` deploys automatically.
>
> Optional: the Turso database above is in Oregon; Settings → Functions →
> Function Region → Portland (pdx1) keeps the app next to it.

## Step 4: Install on both iPhones

On each phone:

1. Open the Vercel address in **Safari**.
2. Type the household password, then tap your name.
3. Tap the **Share** button → **Add to Home Screen** → **Add**.
4. Open the app from the home screen. The first time you scan a barcode or
   take a photo, allow camera access.

Then set your goals: **Settings → Targets** (each of you has your own).

## Check that everything works

- **Settings → Sync & AI**: the database card should say *Turso Cloud* and the
  AI card should show `claude-haiku-5-5` and, as the photo model, `claude-sonnet-5-5` after **Test AI Connection**.
- Log something on one phone, then open the dashboard on the other phone: it
  should appear in the "*Name*'s day" card.
- Scan a barcode from your pantry, and try **+ → AI Meal Scan** with a photo and
  a short note like "half portion, cooked in butter".

## Reminders (optional)

After Forkcast is on your Home Screen, open it from there and go to
**Settings → Reminders** and switch it on (each of you on your own phone).
You get at most one notification a day, around 8–9 pm Eastern, and only when
it helps: nothing logged yet today, or on Sundays a weigh-in or measurements
nudge. Nothing to set up in Vercel: the daily job is in `vercel.json` and the
push keys are created automatically. Optionally add a `CRON_SECRET` variable
in Vercel for extra protection of the daily job.

## Everyday tips

- **Switch person** on a shared phone with the name chip next to the date, or
  in Settings → Household.
- **Personal vs shared**: your diary, goals and weight are yours. Custom foods,
  products you added by barcode, and recipes are shared by both of you.
- **A barcode isn't found?** Tap *Add Product Details* and photograph the nutrition
  label; Claude fills in the numbers. It's then saved for both of you.
- **Backups**: Settings → Data & Theme → **Export Backup** now and then.
- The password is remembered on each phone for about six months.

## Troubleshooting

| Problem | Fix |
|---|---|
| The app says "Setup needed: add SYNC_ACCESS_KEY" | Add the variable in Vercel and redeploy. |
| Photos fail with "rejected the API key" | Check `ANTHROPIC_API_KEY` in Vercel, then redeploy. |
| "API key is not tied to a workspace" | Create a key inside a workspace in the Anthropic Console and replace `ANTHROPIC_API_KEY`, or add `ANTHROPIC_WORKSPACE_ID`, then redeploy. |
| Photos fail with "spend limit" / "busy" | You hit the monthly limit you set in the Anthropic console, or Claude is briefly busy. |
| Data doesn't appear on the other phone | Check the database card in Settings says *Turso Cloud*; if it says *Ephemeral*, the Turso variables are missing. |
| Camera doesn't open | iPhone Settings → Safari → Camera → Allow, and make sure you use the `https://` address. |
