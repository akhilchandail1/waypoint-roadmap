# Code documentation

## [2026-12-04] Roadmap website

**What changed:** The single-file mind map became a static website in `site/`, with the author's name removed. Added an "ML and math essentials" stage and a few missing topics (224 topics, 18 stages).

**Why:** Publish the roadmap as a website with better usability.

**Files touched:**
- `site/*` — new site; `AI Engineer Mind Map.html` is unchanged

**Notes:** The topic outline follows roadmap.sh closely. Check their licence before publishing.

## [2026-12-04] Community features on Supabase

**What changed:** The roadmap is now a flowchart. Members sign in with Google, sync progress, appear on a dashboard and leaderboard, publish notes and links, post and upvote projects, reply, and chat.

**Why:** Turn the roadmap into a community site.

**Files touched:**
- `supabase/migrations/20261204120000_community_schema.sql` — tables, privileges, row level security, rate limits, read functions
- `supabase/migrations/20261204120100_seed_topics.sql` — topic list used for server-side scoring
- `site/config.js` — Supabase URL and publishable key (to be filled in)
- `site/cloud.js` — client, sign-in, progress and note sync
- `site/roadmap.js` — flowchart and build ideas
- `site/community.js`, `site/social.js`, `site/community.css` — community pages
- `site/app.js`, `site/panel.js`, `site/index.html`, `site/styles.css`, `site/views.css` — routing and publishing from a topic
- `site/vendor/supabase.js` — vendored `@supabase/supabase-js` 2.120.0
- `tests/` — database and browser tests

**Setup (manual)**
1. Create a new Supabase project. Do not reuse one: the migration adds a trigger on sign-up.
2. Run the two files in `supabase/migrations/` in the SQL Editor, in name order.
3. In Google Cloud, create a Web OAuth client with redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
4. In Supabase, Authentication > Providers > Google: enter the client ID and secret.
5. Deploy `site/` to a static host (Netlify, Vercel). Supabase does not serve HTML on its default domain.
6. In Supabase, Authentication > URL Configuration: set the site URL and redirect URL to the deployed address.
7. Fill in `site/config.js` and redeploy. Never put a secret or service_role key there.
8. Sign in once, then make yourself moderator with the statement at the end of the schema file.

**Notes:**
- Progress is self-reported, so the leaderboard can be gamed.
- When topics change, regenerate the seed as a new migration. A topic missing from `topics` makes sync fail for that topic's batch.
- Supabase Auth itself stores the Google email and photo address. The app neither copies nor shows them.
- Not built yet: report button, ban screen (set `profiles.banned` in SQL), account deletion, privacy policy page.

**Test cases** (`cd tests && npm install && npm test`)
| # | Scenario | Expected |
|---|---|---|
| 1 | Visitor reads members, chat or leaderboard | Refused; only the member count is public |
| 2 | Member sets own admin or banned flag, or forges vote counts | Refused |
| 3 | Member reads another's progress or private notes | Nothing returned |
| 4 | Non-https or wrong-site profile link | Refused |
| 5 | Posting too fast; banned member posting | Refused |
| 6 | Work done before sign-in | Merged into the account; the account wins on conflicts |
| 7 | Sync fails | Change kept locally and retried |
| 8 | HTML or `javascript:` link in member content | Shown as text; link dropped |
| 9 | Double submit of a project | One project |
| 10 | Sign out | Progress and notes removed from the browser |
| 11 | Supabase not configured | Roadmap works; community pages say so |

Database tests run in an in-memory Postgres with Supabase auth stubbed. Browser tests use a stand-in Supabase client. Neither exercises a live Supabase project, Google sign-in or realtime delivery.

**User workflow**
1. A visitor opens the roadmap and ticks topics; progress stays in the browser.
2. They sign in with Google; progress merges and they appear to other members.
3. On the profile page they set a name, GitHub and LinkedIn, or hide from the leaderboard.
4. On a topic they write private notes and optionally publish a note or link.
5. They post a project; others upvote and reply. Everyone talks in one chat channel.

Edge cases: a different person signing in on the same browser never receives the previous member's data.

## [2026-12-04] Local database and log in / sign up pages

**What changed:** The project now runs against a local Supabase stack. Added Log in and Sign up pages (`#/login`, `#/signup`) with header buttons. Email and password work locally; the Google button is shown as "coming soon".

**Why:** Build and try the community features locally before hosting, and make sign-in visible.

**Files touched:**
- `supabase/config.toml` — local stack settings (site URL on port 8000, 8-character passwords)
- `site/config.js` — local values on `localhost`/`127.0.0.1`, `HOSTED` block for deployment, `emailAuth` and `google` switches
- `site/auth.js` — new log in and sign up pages
- `site/cloud.js`, `site/community.js`, `site/panel.js`, `site/index.html`, `site/community.css` — header buttons and links to the new pages
- `tests/ui.test.mjs`, `tests/mock-supabase.js` — auth page test

**Run locally** (Docker must be running):
```bash
supabase start    # first run applies supabase/migrations to the local database
python3 scripts/serve.py
supabase stop     # keeps the data; `supabase db reset` wipes it
```
Site: http://127.0.0.1:8000 · Database UI: http://127.0.0.1:54323

**Notes:** On a hosted project, Supabase enables email sign-up by default. Turn the Email provider off unless you want it; `emailAuth: false` only hides the form. Set `google: true` once the Google provider is configured. There is no password reset yet. Supabase binds local ports on all interfaces with default credentials, so stop the stack on untrusted networks.

**Test cases**
| # | Scenario | Expected |
|---|---|---|
| 1 | Wrong password | Error shown, still signed out |
| 2 | Password under 8 characters on sign up | Rejected |
| 3 | Sign up with name, email, password | Signed in, profile has that name |
| 4 | Log out, log in again | Progress restored |
| 5 | Supabase not configured | Forms shown disabled with a note |
| 6 | Google not configured | Google button disabled |

**User workflow**
1. Visitor picks Sign up, enters name, email and password, and returns to the page they came from (or the dashboard).
2. Returning member picks Log in.

## [2026-12-04] Local demo data

**What changed:** Added a script that fills the local database with 12 made-up members, their progress, projects, upvotes, replies, shared notes and chat.

**Why:** Show the community pages with content.

**Files touched:**
- `scripts/seed-demo.mjs` — new

**Notes:** Run with `node scripts/seed-demo.mjs` after `supabase start`. It only targets the local Docker database. Re-running replaces the `@demo.example.test` accounts and everything they created, including anything you added while logged in as one. Not for hosted projects: the password is shared and public.

**Test cases**
| # | Scenario | Expected |
|---|---|---|
| 1 | Run twice | Same counts, no duplicates |
| 2 | Log in as the demo user | 34 topics done; community pages filled |
| 3 | Local stack stopped | Script exits with an error |

**User workflow**
1. Run the script, open Log in, enter `demo@demo.example.test` / `demo-pass-1234`.

## [2026-12-04] Waypoint brand, Discord link and member circles

**What changed:** The community is now called Waypoint, with a new logo. The footer links its Discord server. Signed-in members see initials circles on topic chips and stage nodes, and a named list in the topic panel.

**Why:** Give the roadmap an identity and show who has completed what and who is at which stage.

**Files touched:**
- `supabase/migrations/20261204130000_roadmap_people.sql` — `roadmap_people()`, `topic_people()`, one index
- `site/people.js`, `site/people.css` — circles, stage lists, topic panel list, brand and footer styles
- `site/favicon.svg`, `site/index.html`, `site/app.js` — logo, name, footer, export file name `waypoint-progress.json`
- `site/config.js` — Discord invite
- `site/roadmap.js`, `site/panel.js`, `site/cloud.js`, `site/community.js` — wiring and updated privacy wording
- `tests/` — new database and browser tests

**Notes:**
- Run the new migration by hand. Until then the roadmap shows no circles and keeps the old "members here" count.
- Circles use initials. No profile photos are copied or shown.
- Signed-out visitors see no circles.
- The Discord server is owned by the project owner's account; moderation settings are Discord's defaults.

**Test cases**
| # | Scenario | Expected |
|---|---|---|
| 1 | Stage with every core and recommended topic done or skipped, at least one done | Member listed as completed |
| 2 | Skipped topic | Not shown to others |
| 3 | Hidden or banned member | Absent from circles and lists |
| 4 | Visitor calls either new function | Refused |
| 5 | Member name containing HTML; `javascript:` profile link | Shown as text; link dropped |
| 6 | No valid Discord invite | Footer button hidden |

**User workflow**
1. A member signs in and opens the roadmap: circles appear under topics (blue ring learning, green ring completed) and in stage nodes.
2. They open "here now" or "completed" on a stage to read names.
3. They open a topic to see everyone learning or finished, with GitHub and LinkedIn links.
4. They change a status; circles refresh after sync.
5. Unticking "Show me" on the profile removes them from all of these.

## [2026-12-04] Member profiles, chat identities, shared notes in the topic panel

**What changed:** Each member has a profile page (`#/u/<id>`) with banner, circle, points, upvotes, rank, joined date and tabs for projects, notes and links, replies and learning. Chat messages show the sender's circle, a colour per person, and stage and points. Notes and links shared on a topic open inside the topic panel. Names across the site link to profiles.

**Why:** Requested. Also fixes a topic panel that did not open: the likely cause was an older cached page without `people.js`, which made the panel code fail before opening.

**Files touched:**
- `supabase/migrations/20261204140000_member_profile.sql` — `member_profile()`
- `site/profile.js`, `site/profile.css` — new
- `site/panel.js` — opens the panel before loading community extras; shared notes section
- `site/social.js`, `site/community.js`, `site/people.js`, `site/cloud.js`, `site/roadmap.js`, `site/index.html` — profile links, chat layout, colours
- `scripts/serve.py` — local server with caching off
- `tests/` — new database and browser tests

**Notes:** Run the migration by hand, after `20261204130000_roadmap_people.sql`. Circles need the earlier file; profile pages need this one. Chat stage and points cover the top 100 members. No photos or bios are stored.

**Test cases**
| # | Scenario | Expected |
|---|---|---|
| 1 | Community extras fail while opening a topic | Panel still opens |
| 2 | Open a shared note in the topic panel | Body and link shown in place |
| 3 | Hidden member's profile | Name and links only |
| 4 | Banned or unknown member | "Not available" |
| 5 | Visitor calls `member_profile` | Refused |
| 6 | Member name containing HTML; `javascript:` link | Shown as text; link dropped |

**User workflow**
1. A member opens a topic and expands a shared note, then follows "View profile".
2. In chat they pick a circle or name to see that member's profile.
3. Their own header name opens their public profile, with "Edit profile".

## [2026-12-04] Footer bottom row removed

**What changed:** Removed the footer's last row: the progress note, the roadmap.sh credit, and the Export, Import and Reset progress buttons, with their code.

**Why:** Requested.

**Files touched:**
- `site/index.html`, `site/panel.js`, `site/styles.css`, `site/people.css`

**Notes:** Signed-out visitors can no longer back up, move or reset all progress. The roadmap.sh credit is no longer on the site; check their licence before publishing.

## [2026-12-04] Clickable member circles, hide members, idea forum

**What changed:** The roadmap shows member circles only (no "members here" text); selecting a circle opens that profile. A "Hide members" checkbox removes them. Projects gained an Idea forum where members suggest ideas, support them, say they are working on them (with an optional note on how they want to help), and discuss.

**Why:** Requested, so members can collaborate on projects.

**Files touched:**
- `supabase/migrations/20261204150000_idea_forum.sql` — `project_ideas`, `idea_supports`, `idea_builders`, `idea_replies`, counters, rate limits, row level security
- `site/forum.js` — new
- `site/people.js`, `site/people.css`, `site/roadmap.js` — circles and filter
- `site/profile.js`, `site/profile.css`, `site/index.html` — Ideas tab on profiles, wiring
- `scripts/seed-demo.mjs` — demo ideas
- `tests/` — new database and browser tests

**Notes:** Apply migrations `20261204130000`, `140000` and `150000` in order; profiles and circles do not work without the first two. The seed script now needs the forum tables. Who supported an idea is private; who is working on it is visible to members. Collaboration happens in the idea's discussion; there are no private messages.

**Test cases**
| # | Scenario | Expected |
|---|---|---|
| 1 | Select a circle on a stage or topic | That profile opens; the topic panel does not |
| 2 | Tick "Hide members" and reload | Circles stay hidden |
| 3 | Support the same idea twice | Counted once |
| 4 | Join, then leave a team | Count goes up, then down |
| 5 | Join as another member, forge counts, visitor or banned member writes | Refused |
| 6 | Join note containing HTML | Shown as text |

**User workflow**
1. A member opens Projects, then Idea forum, and suggests an idea.
2. Others support it, or pick "I'm working on it too".
3. The team and anyone interested plan in the idea's discussion.

## [2026-12-04] Members hidden by default; GitHub and LinkedIn shown on profiles

**What changed:** The roadmap hides member circles until "Show members" is ticked, and only fetches them then. Profile pages show GitHub and LinkedIn as buttons under the name, with a note when none are added. Local demo members now have placeholder links.

**Why:** Requested: hide members by default, and profile links could not be seen (the demo members had none, and the links were small text in the sidebar).

**Files touched:**
- `site/roadmap.js` — "Hide members" replaced by "Show members", off by default, saved under the new key `air.showPeople` so earlier choices don't carry over.
- `site/people.js` — `roadmap_people` is called only while members are shown.
- `site/profile.js`, `site/profile.css` — links moved from the sidebar to under the name.
- `scripts/seed-demo.mjs` — placeholder `waypoint-demo-<login>` links for every demo member except the demo login.
- `tests/ui.test.mjs`, `tests/mock-supabase.js` — updated for the above.

**Notes:** The placeholder links are made up and are not meant to lead to real profiles. They were filled into empty fields on the existing local demo accounts without reseeding. The topic panel's member list is not affected by the filter.

**Test cases**
| # | Scenario | Input / setup | Expected |
|---|---|---|---|
| 1 | First visit, signed in | No saved choice | No circles; "Show members" unticked |
| 2 | Tick and untick "Show members" | Roadmap | Circles appear, then disappear |
| 3 | Profile with an unsafe GitHub value | `javascript:` link | Only the safe LinkedIn button |
| 4 | Member with no links | Another's profile / own | "No GitHub or LinkedIn added yet" / link to add them |

**User workflow**
1. User opens the roadmap → no member circles.
2. User ticks "Show members" → circles appear; the choice is remembered in this browser.
3. User opens a profile → GitHub and LinkedIn buttons sit under the name; on their own profile, "Add your GitHub or LinkedIn" opens the edit page.

## [2026-12-06] Open source: MIT license and footer link

**What changed:** Added an MIT `LICENSE` and an "Open source on GitHub" button in the footer next to Discord. The GitHub repo is public.

**Why:** Requested: keep the project open source and link it from the site.

**Files touched:** `LICENSE`, `site/index.html` (footer link), `site/people.css` (`.foot-links`).

**Notes:** The link is hard-coded to the repo URL. Only the public publishable key belongs in `site/config.js`; never commit a secret or service_role key.

## [2026-12-06] Hosted settings come from .env

**What changed:** `scripts/build-env.mjs` reads `.env` (or the host's environment variables) and writes `site/env.js`; `site/config.js` reads `window.ENV` for hosted values instead of hard-coded URL and key. `.env.example` lists the names. `.env` and `site/env.js` are git-ignored.

**Why:** Requested, so deployment values are not edited into source. A browser cannot read `.env`, so a small build step generates a public file from it.

**Files touched:** `scripts/build-env.mjs`, `.env.example`, `site/config.js`, `site/index.html` (loads `env.js`, tolerates it missing), `.gitignore`, `tests/env.test.mjs`, `tests/package.json`, `README.md`.

**Notes:** Values in `env.js` are public. The script refuses `sb_secret_` keys and JWTs with role `service_role`. Local development is unchanged and needs no `.env`.

**Test cases**
| # | Scenario | Input / setup | Expected |
|---|---|---|---|
| 1 | Valid values | URL, publishable key, flags | `env.js` has them |
| 2 | Secret key | `sb_secret_…` | Build fails, no `env.js` |
| 3 | service_role JWT | role claim `service_role` | Build fails |

**User workflow:** copy `.env.example` to `.env`, fill it in, run `node scripts/build-env.mjs`, deploy `site/`. On a host, set the variables in its dashboard and use the script as the build command.

## [2026-12-07] Privacy Policy and Terms of Service pages

**What changed:** Added `site/privacy.html` and `site/terms.html`, linked from the footer.

**Why:** Google's OAuth branding screen asks for both links.

**Files touched:** `site/privacy.html`, `site/terms.html`, `site/index.html` (footer links), `site/styles.css` (`.foot-legal`, `.legal`).

**Notes:** Plain static pages, readable without JavaScript. The privacy page describes the current schema and services; update it and its date when data collected, visibility rules or providers change. The Discord invite is hard-coded in both pages and does not follow `DISCORD_INVITE`. The text has not had legal review.

**User workflow:** User clicks a footer link → the page opens → "Back to the roadmap" returns home.

## [2026-12-07] Privacy page mentions Vercel Speed Insights

**What changed:** Replaced the "no analytics" statement in `site/privacy.html` with a description of Speed Insights.

**Why:** Speed Insights was merged into `site/index.html` from GitHub, which made the statement wrong.

**Files touched:** `site/privacy.html`.

## [2026-12-07] Phone and tablet layout fixes

**What changed:** On phones the whole main navigation is visible, the leaderboard shows each row as a card, project tabs wrap on very narrow screens, long titles wrap, the topic drawer and chat use the visible viewport height, and touch screens get larger tap targets. README updated.

**Why:** At 390px "Chat" was off screen and the leaderboard hid the Done and Points columns.

**Files touched:** `site/styles.css`, `site/views.css`, `site/community.css`, `tests/ui.test.mjs`, `README.md`.

**Notes:** The leaderboard card layout is CSS only and places cells by column position, so update the `td:nth-child` rules in `community.css` if a column is added or moved.

**Test cases:** `ui.test.mjs` checks 1440, 1024, 768, 390 and 320px: no sideways scroll, and nav links, tabs and table cells stay on screen.

**User workflow:** User opens the site on a phone → every nav item is reachable → the leaderboard shows points without sideways scrolling.

## [2026-12-07] Whole roadmap on phones, one Sign in button

**What changed:** Narrow screens keep the three-column flowchart instead of stacking it; under 664px it is laid out 640px wide and scaled with CSS `zoom`. The header, join banner and community gate now have a single "Sign in" button.

**Why:** Requested: show the map as roadmap.sh does, and drop the separate Log in and Sign up buttons.

**Files touched:** `site/community.css`, `site/roadmap.js` (`--fit`), `site/auth.js`, `site/cloud.js`, `site/community.js`, `site/panel.js`, `tests/ui.test.mjs`, `README.md`.

**Notes:** Text on the map is small on phones by design; readers pinch to zoom or tap a topic. `#/signup` still exists, reached from "Create an account" on the sign-in page when email sign-in is on. With Google only, the one button covers both.

**User workflow:** Visitor taps Sign in → continues with Google, or signs in by email, or follows "Create an account".
