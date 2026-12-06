# API

The site uses Supabase's REST and RPC endpoints through `supabase-js`. All requests need the publishable key; "member" means a signed-in user's token. Row level security applies everywhere.

## Functions

### POST /rest/v1/rpc/member_count
Number of listed members. **Auth:** public. No fields. **Response 200:** `42`
```js
await sb.rpc("member_count")
```

### POST /rest/v1/rpc/leaderboard
Listed members ranked by points. **Auth:** member.
| Field | Type | Required | Notes |
|---|---|---|---|
| page_size | int | no | default 50, max 100 |
| page_offset | int | no | default 0 |
| on_stage | int | no | only members currently at this stage |

**Response 200**
```json
[{ "rank": 1, "id": "uuid", "name": "Asha", "github": null, "linkedin": null, "points": 120, "done": 14, "stage_no": 3, "learning": "Tokens", "joined": "2026-12-04T10:00:00Z" }]
```
Points: core 10, recommended 6, optional 3, for topics marked done.
```js
await sb.rpc("leaderboard", { page_size: 50, on_stage: 3 })
```

### POST /rest/v1/rpc/community_overview
Dashboard totals. **Auth:** member. No fields.
```json
{ "members": 2, "completed": 13, "active_week": 2, "projects": 1, "stages": { "1": 1, "9": 1 } }
```
```js
await sb.rpc("community_overview")
```

**Errors (functions):** 401/403 when the caller lacks permission.

### POST /rest/v1/rpc/roadmap_people
Previews of members across the roadmap. **Auth:** member.
| Field | Type | Required | Notes |
|---|---|---|---|
| stage_preview | int | no | people per stage group, default 12, max 24 |
| topic_preview | int | no | people per topic status, default 3, max 6 |

**Response 200** (empty groups are omitted)
```json
{ "stages": { "1": { "here": [{ "id": "uuid", "name": "Asha" }], "here_count": 1, "finished": [], "finished_count": 0 } },
  "topics": { "py": { "done": [{ "id": "uuid", "name": "Asha" }], "done_count": 1, "doing": [], "doing_count": 0 } } }
```
```js
await sb.rpc("roadmap_people")
```

### POST /rest/v1/rpc/topic_people
Members who have done or are learning one topic. **Auth:** member.
| Field | Type | Required | Notes |
|---|---|---|---|
| on_topic | text | yes | topic id |
| page_size | int | no | default 30, max 100 |
| page_offset | int | no | default 0 |

**Response 200** (`total` is the count before paging)
```json
[{ "id": "uuid", "name": "Asha", "github": null, "linkedin": null, "status": "done", "total": 1 }]
```
```js
await sb.rpc("topic_people", { on_topic: "py" })
```

**Errors:** 401/403 for visitors.

## Tables
| Table | Read | Insert | Update | Delete | Paging |
|---|---|---|---|---|---|
| profiles | member | on sign-up (trigger) | own: name, github, linkedin, listed | with the auth user | by id |
| topics | public | migration only | migration only | migration only | n/a |
| progress, private_notes | own | own | own | own | at most one row per topic |
| shares | member | own | none | own or admin | newest first, 20 |
| messages | member | own | none | own or admin | `id < cursor`, 50 |
| projects | member | own | none | own or admin | by votes or newest, 20 |
| project_replies | member | own | none | own or admin | newest first, 20 |
| project_votes | own | own, one per project | none | own | n/a |

```bash
curl "$SUPABASE_URL/rest/v1/messages?select=id,body&order=id.desc&limit=50" \
  -H "apikey: $PUBLISHABLE_KEY" -H "Authorization: Bearer $MEMBER_TOKEN"
```

**Limits:** messages 10 per 30 s; replies 20 per 5 min; shares 20 per hour; projects 5 per hour. Exceeding one returns 400 with message `rate_limited`.
**Errors:** `23514` invalid value; `23505` duplicate vote; `42501` not permitted.
**Realtime:** channel on `public.messages`, INSERT and DELETE.

## Auth
Called through `supabase-js`. **Auth:** public.

| Call | Endpoint | Fields | Success | Errors (`code`) |
|---|---|---|---|---|
| `sb.auth.signUp` | POST /auth/v1/signup | email, password (8+), data.full_name | session; profile created by trigger | `user_already_exists`, `weak_password` |
| `sb.auth.signInWithPassword` | POST /auth/v1/token?grant_type=password | email, password | session | `invalid_credentials` |
| `sb.auth.signInWithOAuth` | GET /auth/v1/authorize?provider=google | redirectTo | redirect | provider not enabled |

```js
await sb.auth.signUp({ email, password, options: { data: { full_name: "Asha" } } })
```
Rate limits are Supabase Auth's. Without email confirmation (local), sign-up returns a session at once.

## Member profile

### POST /rest/v1/rpc/member_profile
One member's public profile. **Auth:** member.

| Field | Type | Required | Notes |
|---|---|---|---|
| member | uuid | yes | |

**Response 200** (`null` if banned or unknown; rank, points and learning are null and `stages`/`recent` empty for hidden members)
```json
{ "id": "uuid", "name": "Asha", "github": null, "linkedin": null, "joined": "2026-08-06T10:00:00Z", "listed": true, "rank": 1, "points": 1327, "done": 168, "stage_no": 12, "learning": "Prompt injection attacks", "upvotes": 7, "stages": { "1": 9 }, "recent": [{ "topic_id": "py", "status": "done", "at": "2026-12-01T10:00:00Z" }] }
```
**Errors:** 401/403 for visitors; `22P02` for a malformed id.
```js
await sb.rpc("member_profile", { member: id })
```
`recent` is capped at 20.

## Idea forum tables
| Table | Read | Insert fields | Delete | Paging |
|---|---|---|---|---|
| project_ideas | member | user_id, title (3-100), description (10-4000) | own or admin | by support or newest, 20 |
| idea_supports | own | user_id, idea_id | own | one per idea |
| idea_builders | member | user_id, idea_id, note (≤200) | own or admin | up to 200 for the ideas on screen |
| idea_replies | member | user_id, idea_id, body (1-2000) | own or admin | newest first, 20 |

No updates. `support_count`, `builder_count` and `reply_count` are set by the database.
**Limits:** ideas 5 per hour; replies 20 per 5 min. **Errors:** `23505` already supporting or joined; `23514` invalid value; `42501` not permitted.
```js
await sb.from("idea_builders").insert({ user_id, idea_id: 1, note: "I can do the UI" })
```
