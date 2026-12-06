# Architecture

```mermaid
flowchart LR
  B[Browser: static site] -->|files| H[Static host: Netlify or Vercel]
  B -->|Google sign-in| A[Supabase Auth]
  B -->|REST and RPC| D[(Supabase Postgres + RLS)]
  D -->|new and deleted messages| R[Supabase Realtime] --> B
```

## Static site with Supabase as the backend
- **Decision:** Plain HTML, CSS and JavaScript with no build step; the browser talks to Supabase directly.
- **Alternatives:** A framework with its own server (more to run, no current need); hosting pages on Supabase (HTML is not served on the default domain).
- **Trade-offs:** Simple and cheap to host. No server-side rendering, so community content is not indexed by search engines.
- **Impact:** All authorization lives in the database (privileges, row level security, constraints, triggers).

## Local-first progress
- **Decision:** Progress and notes are written to the browser first, then queued to the database with idempotent upserts.
- **Alternatives:** Database only (would require sign-in to try the roadmap).
- **Trade-offs:** Works offline and signed out. Two devices editing the same topic resolve to the last write.

## Community read models
- **Decision:** Leaderboard and dashboard come from `security definer` functions that expose totals only, so raw progress stays private.
- **Alternatives:** Making progress readable to members (leaks detail); stored counters (more moving parts).
- **Trade-offs:** Totals are computed per request. Beyond a few thousand active members, move them to a materialized view.
- **Impact:** `member_stats()` is the single place that defines points and a member's current stage.

## Local development stack and email sign-in
- **Decision:** Develop against the Supabase CLI stack in Docker, using the same migrations as hosting. `config.js` picks local values by hostname. Email and password sign-in is on locally.
- **Alternatives:** A plain local Postgres (no auth, REST or realtime, so the site could not use it); waiting for Google OAuth (community pages could not be tried).
- **Trade-offs:** Needs Docker. Two sign-in methods to keep working until the hosted choice is made.
- **Impact:** Auth now has an email path in addition to Google; the hosted Email provider setting controls whether it is accepted.

## Per-topic progress visible to members
- **Decision:** Listed members' "done" and "learning" topics are visible to other signed-in members through `roadmap_people()` and `topic_people()`. This replaces the totals-only rule above for those two statuses.
- **Alternatives:** Stage-level circles only (does not show who completed a topic); opening the `progress` table to members (would also expose skipped topics).
- **Trade-offs:** Less private. `roadmap_people()` is computed per roadmap view; cache or materialize it beyond a few thousand members.
- **Impact:** The profile "Show me" setting now also controls the roadmap circles. Discord is an external link only, with no integration.

## Public member profiles
- **Decision:** A `security definer` function returns one member's public totals and recent topics; their posts are read through existing member-readable tables.
- **Alternatives:** Making raw progress readable (would expose skipped topics and hidden members).
- **Trade-offs:** Rank is computed per request, like the leaderboard.
- **Impact:** New route `#/u/<id>`; no new tables.

## Idea forum
- **Decision:** Separate idea tables with trigger-kept counters, following the projects pattern.
- **Alternatives:** Reusing `projects` with a status column (mixes finished work with proposals and its required rules).
- **Trade-offs:** Four more tables; builder circles are capped at 200 rows per page of ideas.
- **Impact:** New routes `#/forum` and `#/forum/<id>`; profiles list a member's ideas.
