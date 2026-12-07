# Waypoint

A community roadmap for becoming an AI engineer. It lists the topics in order, lets you track your own progress, and shows where other learners are.

It is a plain HTML, CSS and JavaScript site with no build step, backed by [Supabase](https://supabase.com) (Postgres, auth, row level security) for the community features. The roadmap itself works without any backend.

License: [MIT](LICENSE)

## Features

**Roadmap (no account needed)**
- Flowchart of stages and topics, marked Core, Recommended or Optional, with a side panel for each topic (what to learn, what to build, links, notes).
- Progress (Learning, Done) saved in your browser; search with `/`; "Hide optional" filter; light and dark theme.
- Works on phones, tablets and desktops (see [Screen sizes](#screen-sizes)).

**Community (sign in)**
- Email and password sign-in locally; Google sign-in when hosted.
- Progress syncs to your account and merges with what you did before signing in.
- **Members on the roadmap:** circles on each stage and topic show who is learning or has finished it. Hidden by default; tick "Show members".
- **Profiles:** Reddit-style page per member with stats, projects, ideas, shared notes, replies, learning progress, and GitHub and LinkedIn links.
- **Dashboard and leaderboard:** points, rank and stage, computed on the server.
- **Shared notes and links** on any topic; private notes stay private until you publish them.
- **Projects:** post what you built, upvote, reply.
- **Idea forum:** suggest a project, support ideas, and say "I'm working on it too" to find collaborators.
- **Chat:** a common chat room with per-person colours.
- Members can hide themselves from the roadmap and leaderboard.

[Privacy Policy](site/privacy.html) and [Terms of Service](site/terms.html) pages are linked from the footer.

## Screen sizes

| Width | Layout |
|---|---|
| Over 1180px | Full header with a search box, three-column flowchart |
| 981 to 1180px | Search shrinks to an icon |
| 980px and below | Narrower flowchart, dashboard becomes one column |
| 561 to 900px (tablet) | Navigation moves to its own row under the logo |
| Under 664px (phone) | The whole flowchart is scaled to fit the screen (pinch to zoom); leaderboard rows become cards at 640px and below |

On touch screens, buttons and checkboxes get larger tap targets. The browser tests check every page at 1440, 1024, 768, 390 and 320px wide.

## Run it locally

Requirements: [Docker](https://docs.docker.com/get-docker/), the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), Python 3 and Node.js 20+.

```bash
git clone https://github.com/akhilchandail1/waypoint-roadmap.git
cd waypoint-roadmap

# 1. Start the local Supabase stack. On a fresh database it applies
#    every file in supabase/migrations/ in order.
supabase start

# 2. (Optional) Fill it with 12 made-up members, chat, projects and ideas.
node scripts/seed-demo.mjs

# 3. Serve the site
python3 scripts/serve.py        # http://127.0.0.1:8000
```

Open http://127.0.0.1:8000. If you ran the demo data, log in with `demo@demo.example.test` / `demo-pass-1234`. Otherwise use Sign in, then "Create an account".

Local services: API `http://127.0.0.1:54321`, database port `54322`, Supabase Studio `http://127.0.0.1:54323`.

`site/config.js` picks the local stack automatically (no `.env` needed) when the page is opened from `localhost` or `127.0.0.1`. The demo seed script only works against the local stack. Never run it against a hosted project.

### Tests

```bash
cd tests
npm install
npm test
```

- `db.test.mjs` runs the migrations in an in-memory Postgres (PGlite) and checks security rules, counters and functions.
- `env.test.mjs` checks the `.env` build script, including that secret keys are refused.
- `ui.test.mjs` drives headless Chrome against a mock Supabase (needs Google Chrome; set `CHROME` to its path if you are not on macOS). It also checks that nothing is cut off at phone and tablet widths. Run `node ui.test.mjs <dir>` to save screenshots to a folder.

## System design

```
Browser (static files in site/)
  ├─ localStorage ── progress, theme, filters   (works offline, no account)
  └─ supabase-js ───────────────┐
                                ▼
                     Supabase (Postgres + Auth + REST)
                       ├─ tables with row level security
                       ├─ security definer functions (leaderboard, members, profiles)
                       └─ triggers (counters, rate limits)
```

- **Static front end.** `site/app.js` is a small hash router (`#/`, `#/community`, `#/u/<id>`, `#/forum` and so on). Each page is registered in a `PAGES` table; scripts load in order from `index.html`. No framework, no bundler.
- **Local-first progress.** Changes are written to the browser first and synced to the database in the background, with retry. Signing in merges both sides.
- **Authorization lives in the database.** The browser only holds the public publishable key. Row level security decides who can read and write each row, column grants limit what can be inserted or updated, and the UI never relies on hiding a button.
- **Server-side read models.** Leaderboard, roadmap circles and member profiles are `security definer` functions that return only what a member may see (hidden members expose nothing).
- **Abuse limits.** Counters (upvotes, supports, replies) are kept by triggers, so clients cannot forge them. Posting is rate limited per member.
- **Schema as files.** `supabase/migrations/` is the single source of truth. Each file is safe to re-run and ends with a commented rollback.

More detail: [architecture.md](architecture.md) (decisions and trade-offs), [API.md](API.md) (functions, tables, auth), [code-documentation.md](code-documentation.md) (change log with test cases).

### Project layout

```
site/          the website (index.html, app.js, pages, styles, data-*.js = roadmap content)
supabase/      config.toml and migrations/
scripts/       serve.py (local server), build-env.mjs (.env to site/env.js),
               seed-demo.mjs (local demo data)
tests/         database and browser tests
```

## Deploy

1. Create a Supabase project and run each file in `supabase/migrations/` in the SQL Editor, in name order.
2. Copy `.env.example` to `.env` and fill in the project URL and publishable key. A browser cannot read `.env`, so `node scripts/build-env.mjs` turns it into `site/env.js` (not committed). On Netlify or Vercel, set the same names as environment variables in the dashboard and use `node scripts/build-env.mjs` as the build command, with `site` as the publish directory.
3. Enable Google in Supabase (Authentication > Providers) with an OAuth client from Google Cloud. In Google Cloud, set the client's authorized redirect URI to `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. In Supabase, add your site URL under Authentication > URL Configuration.
4. Publish the `site/` folder on any static host. The only build step is `node scripts/build-env.mjs`. `index.html` also loads Vercel Speed Insights, which only reports when hosted on Vercel.

**Never put a secret or `service_role` key in `.env`, `site/config.js` or anywhere in this repo.** Everything in `env.js` is public to every visitor; the publishable key is safe there because row level security protects the data. The build script refuses a key that looks like a secret. `.env` and `site/env.js` are git-ignored.

## Editing the roadmap

Topics live in `site/data-1.js` and `site/data-2.js` as arrays: id, title, level, summary, key points, a project to build, and links. Topic rows are also seeded in the database by `supabase/migrations/20261204120100_seed_topics.sql`, so add a new migration when you add or rename topics.

## Contributing

Issues and pull requests are welcome. Run `npm test` in `tests/` before opening one. For schema changes, add a new migration file instead of editing an existing one, and update the docs listed above.
