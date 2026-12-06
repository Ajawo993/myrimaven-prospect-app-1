# Prospect Desk

Prospect Desk is a sales workspace for a business that sells workforce solutions or services to organizations (it was built for a career-exploration startup). It finds organizations showing workforce concerns such as high turnover or retraining needs, helps the user check whether each one is worth contacting, and tracks every conversation from first contact to follow-up.

This README is for the developer who takes over: how to run it, configure it, deploy it, and where the logic lives.

> Built for one client (a career-exploration startup) and kept brand-neutral, so any business in that space can use it. Product documentation for the business side is separate; this file is technical.

---

## 1. Stack and how the parts fit

| Part | What it is | What it does here |
|---|---|---|
| Frontend | Next.js 16 (App Router), React 19, plain JavaScript, one CSS file | All screens. Client components in `components/`, pages in `app/*/page.js` |
| Server | Next.js route handlers in `app/api/*/route.js`, running as Vercel Functions (Node.js, fluid compute) | AI calls, job-posting lookups, email, calendar, the two scheduled jobs. All third-party keys live only here |
| Database and auth | Supabase (Postgres + Auth) | Accounts (email/password, Google, GitHub), all app data, row-level security |
| AI | Anthropic API, model `claude-haiku-4-5-20251001`, with Claude's web search tool | Assess an organization, research agent, finder agent, weekly discovery agent, daily email drafts |
| External API | Adzuna job search API | Counts an employer's job postings in the last 60 days (a hiring signal) |
| Email | Resend | The optional daily follow-up email, sent only to the account owner |
| Calendar | Google Calendar API (OAuth) | Puts follow-up dates on the user's calendar |
| Hosting | Vercel (Hobby), domain DNS on Cloudflare | Builds on every push to `main`; runs two daily cron jobs from `vercel.json` |

**Request flow:** the browser talks to Supabase directly for reading and saving the user's own data (protected by row-level security), and to `app/api/*` for anything that needs a secret key. API routes check the user's Supabase access token (`requireUser` in `lib/server.js`), apply a per-user daily limit (`api_usage` table), call the outside service, and return JSON. The two cron routes run without a user and use the Supabase secret key, filtering every query by `user_id`.

---

## 2. Run it locally

Needs **Node.js 20.9+**.

```bash
git clone <this repo>
cd <repo>
npm install
cp .env.example .env.local   # or create .env.local by hand, see section 3
npm run dev                  # http://localhost:3000
```

- With **no environment variables**, the app still runs: no sign-in, data saved in the browser, sample organizations from `lib/catalog*.js`, AI buttons hidden.
- With only the two `NEXT_PUBLIC_SUPABASE_*` variables, sign-in and the database work. Each other key switches on one feature.
- Add `http://localhost:3000/**` to Supabase → Authentication → URL Configuration → Redirect URLs, or sign-in redirects will fail locally.
- `npm run build` must pass before pushing; Vercel runs the same command.

---

## 3. Environment variables

Set them in Vercel → **Settings → Environment Variables** (and in `.env.local` for local work), then **redeploy**: values are read at build or start time. **Never commit values.** Variables starting with `NEXT_PUBLIC_` are sent to the browser, so only the two Supabase public values may use that prefix.

### Required for sign-in and saving

| Variable | What it's for | Where to get it |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project the app talks to | Supabase → Project Settings → API Keys → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key for browser access (safe to expose; RLS protects data) | Same page → publishable key (`sb_publishable_…`). `NEXT_PUBLIC_SUPABASE_ANON_KEY` also works for older projects |
| `SUPABASE_SECRET_KEY` | **Server only.** Bypasses RLS for the cron jobs, settings and calendar tokens | Same page → secret key (`sb_secret_…`). `SUPABASE_SERVICE_ROLE_KEY` also works |

### AI and job postings

| Variable | What it's for | Where to get it |
|---|---|---|
| `ANTHROPIC_API_KEY` | All AI features; web search needs Claude | console.anthropic.com → API Keys (prepaid credit; set a monthly limit) |
| `ANTHROPIC_MODEL` (optional) | Override the model | Default `claude-haiku-4-5-20251001` |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (optional, legacy) | Fallback provider. **If set, it takes priority and the web-search agents switch off.** Leave unset | openrouter.ai → Keys |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Job-posting counts | developer.adzuna.com → free registration |
| `ADZUNA_COUNTRY` (optional) | Adzuna country | Default `ca` |
| `LIMIT_AI_PER_DAY`, `LIMIT_JOBS_PER_DAY` (optional) | Per-user daily limits | Defaults 40 and 100 |

### Daily email, calendar and scheduled jobs

| Variable | What it's for | Where to get it |
|---|---|---|
| `CRON_SECRET` | Only Vercel Cron may call `/api/cron/*` (sent as `Authorization: Bearer …`) | Any long random string you generate |
| `RESEND_API_KEY` | Sends the daily email | resend.com → API Keys. Without a verified domain, Resend only delivers to the Resend account's own email |
| `DIGEST_FROM` (optional) | Sender address | Default `Prospect Desk <onboarding@resend.dev>`; set once a domain is verified in Resend |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Calendar connection | Google Cloud Console → Google Auth Platform → Clients (Web application). Also enable the Google Calendar API, add the `calendar.events` scope, and add the redirect URI `https://<your-domain>/api/calendar/callback` |
| `DISCOVERY_REGION`, `DISCOVERY_MAX` (optional) | Weekly discovery agent's region and cap | Defaults `Alberta, Canada` and 60 |
| `APP_URL` (optional) | Public address used in email and calendar links | Defaults to Vercel's production URL |

### Testing only

| Variable | What it's for |
|---|---|
| `SIMULATE_FAILURE` | `jobs`, `ai` or `jobs,ai` makes those services fail on purpose, to test the error paths. **Must be unset in production** |

---

## 4. Database setup and seed data

In Supabase → **SQL Editor**, run these files from `supabase/` in this order (each is safe to run again):

| Order | File | What it does |
|---|---|---|
| 1 | `schema.sql` | All tables, row-level security, the `save_prospect` function, `api_usage`, `user_settings`, `discovery_runs` |
| 2 | `seed.sql` | 60 **fictional** sample organizations for Discover |
| 3 | `sample_data.sql` | The starter workspace: 40 **fictional** sample prospects copied into each new account, plus `load_sample_data()` and `reset_my_workspace()` |
| 4 | `wording.sql` | Rewrites older sample text so it addresses the user as "you" (only needed on databases seeded before December 2026) |

`usage_limits.sql`, `updates.sql` and `discovery.sql` are the same pieces as in `schema.sql`, kept separately for databases created before those features existed.

**Tables**

| Table | Holds | Access |
|---|---|---|
| `organizations` | Discover list: 60 samples + real ones added by the weekly agent (`source = 'agent'`) | Signed-in users read; only the server writes |
| `prospects` | A saved organization: status, fit answers, next step, follow-up date, notes, assessment | Owner only (RLS on `user_id`) |
| `contacts` | People at a prospect: role, purchasing authority, connection | Owner only |
| `outreach` | Each contact attempt: date, channel, outcome, reason, what was learned | Owner only |
| `evidence`, `unknowns` | Evidence items (checked or not) and open questions per prospect | Owner only |
| `starter_prospects` | Template for the sample workspace | Read by database functions only |
| `api_usage` | One row per AI or job-search call, for daily limits | Owner reads and inserts own rows |
| `user_settings` | Daily-email setting, time zone, Google refresh token, calendar sync state | No browser access at all; server only |
| `discovery_runs` | Log of each weekly discovery run | Signed-in users read; server writes |

Sample data: `supabase/generate-sample-data.mjs` regenerates `seed.sql` and `sample_data.sql` from `lib/catalog-*.js`. All sample organizations and prospects are synthetic and tagged "Sample" in the UI; prospect ids start with `sp-`.

**Supabase Auth settings:** Authentication → URL Configuration → Site URL = your domain, Redirect URLs = `https://<your-domain>/**`. Providers: Email (on), Google and GitHub (client IDs from Google Cloud / GitHub Developer Settings; callback `https://<project-ref>.supabase.co/auth/v1/callback`). The login screen only shows provider buttons that are switched on.

---

## 5. Deployment: Vercel and Cloudflare

**Vercel**
1. Import the GitHub repo; Framework Preset **Next.js**, default build settings.
2. Add the environment variables (section 3). Every push to `main` deploys to production.
3. `vercel.json` turns on **fluid compute** (needed: the AI agents run for up to 2 minutes; route-level `maxDuration` is 120 s for `/api/find` and `/api/research`, 180 s for the discovery cron) and defines two cron jobs:
   - `/api/cron/daily` at 14:00 UTC: daily emails and calendar sync
   - `/api/cron/discover` at 15:00 UTC: runs the discovery agent when the last good run is 7+ days old, so a failed week retries the next day
   Check them under Settings → Cron Jobs; the **Run** button triggers one manually. Hobby plans run crons once a day, within the hour.

**Cloudflare (custom domain)**
1. In Vercel → Settings → **Domains**, add the domain (and `www`). Vercel shows the exact DNS records to create.
2. In Cloudflare → the domain → **DNS**, add those records (an `A` record for the root and a `CNAME` for `www`) with **Proxy status: DNS only** (grey cloud), so Vercel can issue the SSL certificate.
3. Back in Vercel, wait for "Valid Configuration", and set the custom domain as primary (redirect the `vercel.app` address to it).
4. Update everything that stores the address: Supabase Site URL and Redirect URLs, Google OAuth authorized origins and the calendar redirect URI, and `APP_URL` if set.

---

## 6. Where the logic lives

| Area | File(s) |
|---|---|
| Fit rating rules (8 questions, must-haves, Strong/Moderate/Weak) | `lib/fit.js` |
| Statuses, signals, outreach options | `lib/constants.js` |
| Prospect shape, creating a prospect from an organization | `lib/prospect.js` |
| Reading and saving data (Supabase or browser) | `lib/storage.js`, `components/ProspectsProvider.js` |
| Server helpers: sign-in check, daily limits, error logging, Adzuna, AI calls, the research and finder agents | `lib/server.js` |
| All AI prompts and the shape the AI must answer in | `lib/prompts.js` |
| Weekly discovery agent | `lib/discovery.js`, `app/api/cron/discover/route.js` |
| Daily email and Google Calendar | `lib/updates.js`, `app/api/cron/daily`, `app/api/updates*`, `app/api/calendar/*` |
| Workflow stages and the per-stage checklist | `components/Workflow.js` |
| Screens | `components/DiscoverView.js`, `ProspectListView.js`, `ProspectProfileView.js`, `LearningsView.js`, `SettingsView.js`, `LoginView.js` |
| Onboarding, business details, guided tour | `components/Welcome.js`, `Business.js`, `Tour.js` |
| Privacy page | `app/privacy/page.js` |
| Styles (light/dark via CSS variables) | `app/globals.css` |

**API endpoints**

| Method | Path | Does | Who can call |
|---|---|---|---|
| GET | `/api/status` | Which features are switched on | Anyone |
| POST | `/api/analyze` | AI assessment of one organization | Signed-in, AI limit |
| POST | `/api/suggest` | AI suggestions without web search (fallback) | Signed-in, AI limit |
| POST | `/api/find` | Finder agent: searches the web for matching organizations | Signed-in, AI limit |
| POST | `/api/research` | Research agent: new evidence for one prospect | Signed-in, AI limit |
| GET | `/api/jobs` | Adzuna job-posting count for an employer | Signed-in, jobs limit |
| GET, POST | `/api/updates` | Read or change daily-email settings | Signed-in (own row) |
| POST | `/api/updates/test` | Send today's email now | Signed-in, AI limit |
| POST | `/api/calendar/start` | Google consent link | Signed-in |
| GET | `/api/calendar/callback` | Google returns here; stores the token | Google redirect with signed state |
| POST | `/api/calendar/sync` | Sync follow-up dates to the calendar | Signed-in (own data) |
| POST | `/api/calendar/disconnect` | Remove events and revoke access | Signed-in (own data) |
| GET | `/api/cron/daily` | Daily emails and calendar sync | Vercel Cron (`CRON_SECRET`) |
| GET | `/api/cron/discover` | Weekly discovery agent | Vercel Cron (`CRON_SECRET`) |

**Rules the code enforces whatever the AI says:** evidence is kept only if its link is a page the AI's own searches returned; fit ratings are computed by `lib/fit.js`, not by the AI; job counts come from Adzuna, not the AI; nothing the AI finds is saved until the user clicks to add it (the weekly agent only adds to the shared Discover list, never to anyone's prospects); emails go only to the account owner, never to prospects.

**Logs:** every server error is logged as `[api/<route>] <status> <message> | <detail>`; search Vercel → Logs for the route name.

---

## 7. Known issues and next steps

**Known issues**
- One user role. Every account is a regular user who owns its own data; there's no admin or team sharing.
- The daily email only reaches the Resend account owner until a sending domain is verified in Resend.
- While the Google consent screen is in Testing mode, calendar access expires after 7 days and only listed test users can connect.
- The Discover organization list is shared by all accounts; there's no per-user "hide this organization" yet.
- AI web searches take 30 seconds to 2 minutes, and Anthropic is billed per use (cents per search).
- No automated test suite in the repo; the agents and email/calendar logic were tested with stubbed services during development.

**Suggested next steps**
1. Teams: an `organization_members` table so several salespeople share prospects, with an admin role.
2. Verify a sending domain in Resend and publish the Google consent screen.
3. Let users hide or flag organizations on Discover, and feed that back into the weekly search.
4. Pass the user's business details into the AI prompts, so other kinds of businesses can use it.
5. Add automated tests (fit rules, evidence filtering, digest rules) and a CI check on pull requests.
