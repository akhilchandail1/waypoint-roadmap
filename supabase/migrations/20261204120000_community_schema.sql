-- AI Engineer Roadmap: community schema (run first, in a NEW Supabase project).
begin;

-- ---------- tables ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  github      text check (github ~ '^https://github\.com/[A-Za-z0-9-]{1,39}/?$'),
  linkedin    text check (linkedin ~ '^https://(www\.)?linkedin\.com/in/[^/?#[:space:]]{1,100}/?$'),
  listed      boolean not null default true,
  is_admin    boolean not null default false,
  banned      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.topics (
  id        text primary key,
  stage_id  text not null,
  stage_no  int  not null,
  title     text not null,
  level     text not null check (level in ('core', 'rec', 'opt'))
);

create table if not exists public.progress (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  topic_id   text not null references public.topics (id) on delete cascade,
  status     text not null check (status in ('doing', 'done', 'skip')),
  updated_at timestamptz not null default now(),
  primary key (user_id, topic_id)
);
create index if not exists progress_topic_idx on public.progress (topic_id);

create table if not exists public.private_notes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  topic_id   text not null references public.topics (id) on delete cascade,
  body       text not null default '' check (char_length(body) <= 20000),
  links      jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and octet_length(links::text) <= 20000),
  primary key (user_id, topic_id)
);
create index if not exists private_notes_topic_idx on public.private_notes (topic_id);

-- Notes and links a member chooses to publish.
create table if not exists public.shares (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  topic_id   text references public.topics (id) on delete set null,
  title      text not null check (char_length(btrim(title)) between 1 and 120),
  body       text not null default '' check (char_length(body) <= 5000),
  url        text check (url ~ '^https://[^[:space:]]+\.[^[:space:]]+$' and char_length(url) <= 500),
  created_at timestamptz not null default now(),
  check (url is not null or char_length(btrim(body)) > 0)
);
create index if not exists shares_user_idx on public.shares (user_id, created_at);
create index if not exists shares_topic_idx on public.shares (topic_id, id desc);

create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists messages_user_idx on public.messages (user_id, created_at);

create table if not exists public.projects (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 3 and 100),
  description  text not null check (char_length(btrim(description)) between 10 and 4000),
  repo_url     text check (repo_url ~ '^https://[^[:space:]]+\.[^[:space:]]+$' and char_length(repo_url) <= 500),
  demo_url     text check (demo_url ~ '^https://[^[:space:]]+\.[^[:space:]]+$' and char_length(demo_url) <= 500),
  upvote_count int not null default 0,
  reply_count  int not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists projects_user_idx on public.projects (user_id, created_at);
create index if not exists projects_top_idx on public.projects (upvote_count desc, id desc);

create table if not exists public.project_votes (
  project_id bigint not null references public.projects (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  primary key (project_id, user_id)
);
create index if not exists project_votes_user_idx on public.project_votes (user_id);

create table if not exists public.project_replies (
  id         bigint generated always as identity primary key,
  project_id bigint not null references public.projects (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  body       text   not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists project_replies_project_idx on public.project_replies (project_id, id);
create index if not exists project_replies_user_idx on public.project_replies (user_id, created_at);

-- ---------- helpers and triggers ----------
create or replace function public.can_post() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not banned)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin and not banned)
$$;

-- A profile per sign-up. Only the display name is copied from Google: no email, no photo.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'Member'), 60))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, name)
select id, left(coalesce(nullif(btrim(raw_user_meta_data ->> 'full_name'), ''), 'Member'), 60) from auth.users
on conflict (id) do nothing;

create or replace function public.touch_progress() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists progress_touch on public.progress;
create trigger progress_touch before insert or update on public.progress
  for each row execute function public.touch_progress();

-- Spam guard. Arguments: max rows, window in seconds.
create or replace function public.rate_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare recent int;
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text || tg_table_name));
  execute format('select count(*) from public.%I where user_id = $1 and created_at > now() - make_interval(secs => $2)', tg_table_name)
    into recent using new.user_id, tg_argv[1]::double precision;
  if recent >= tg_argv[0]::int then
    raise exception 'rate_limited' using hint = 'You are posting too fast. Wait a little and try again.';
  end if;
  return new;
end $$;
drop trigger if exists messages_rate on public.messages;
create trigger messages_rate before insert on public.messages for each row execute function public.rate_limit('10', '30');
drop trigger if exists shares_rate on public.shares;
create trigger shares_rate before insert on public.shares for each row execute function public.rate_limit('20', '3600');
drop trigger if exists projects_rate on public.projects;
create trigger projects_rate before insert on public.projects for each row execute function public.rate_limit('5', '3600');
drop trigger if exists replies_rate on public.project_replies;
create trigger replies_rate before insert on public.project_replies for each row execute function public.rate_limit('20', '300');

create or replace function public.count_votes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.projects set upvote_count = upvote_count + case when tg_op = 'INSERT' then 1 else -1 end
  where id = case when tg_op = 'INSERT' then new.project_id else old.project_id end;
  return null;
end $$;
drop trigger if exists votes_count on public.project_votes;
create trigger votes_count after insert or delete on public.project_votes for each row execute function public.count_votes();

create or replace function public.count_replies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.projects set reply_count = reply_count + case when tg_op = 'INSERT' then 1 else -1 end
  where id = case when tg_op = 'INSERT' then new.project_id else old.project_id end;
  return null;
end $$;
drop trigger if exists replies_count on public.project_replies;
create trigger replies_count after insert or delete on public.project_replies for each row execute function public.count_replies();

-- ---------- privileges: nothing by default, then only what the app needs ----------
revoke all on public.profiles, public.topics, public.progress, public.private_notes, public.shares,
  public.messages, public.projects, public.project_votes, public.project_replies from anon, authenticated;

grant select (id, name, github, linkedin, listed, is_admin, created_at) on public.profiles to authenticated;
grant update (name, github, linkedin, listed) on public.profiles to authenticated;
grant select on public.topics to anon, authenticated;
grant select, insert, update, delete on public.progress, public.private_notes to authenticated;
grant select, delete on public.shares, public.messages, public.projects, public.project_replies to authenticated;
grant insert (user_id, topic_id, title, body, url) on public.shares to authenticated;
grant insert (user_id, body) on public.messages to authenticated;
grant insert (user_id, title, description, repo_url, demo_url) on public.projects to authenticated;
grant insert (user_id, project_id, body) on public.project_replies to authenticated;
grant select, insert, delete on public.project_votes to authenticated;

-- ---------- row level security ----------
alter table public.profiles        enable row level security;
alter table public.topics          enable row level security;
alter table public.progress        enable row level security;
alter table public.private_notes   enable row level security;
alter table public.shares          enable row level security;
alter table public.messages        enable row level security;
alter table public.projects        enable row level security;
alter table public.project_votes   enable row level security;
alter table public.project_replies enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (true);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists topics_read on public.topics;
create policy topics_read on public.topics for select to anon, authenticated using (true);

drop policy if exists progress_own on public.progress;
create policy progress_own on public.progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists notes_own on public.private_notes;
create policy notes_own on public.private_notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Community content: members read; authors write; authors and admins delete.
do $$
declare t text;
begin
  foreach t in array array['shares', 'messages', 'projects', 'project_replies'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()) and public.can_post())', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()) or public.is_admin())', t || '_delete', t);
  end loop;
end $$;

drop policy if exists votes_read on public.project_votes;
create policy votes_read on public.project_votes for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists votes_insert on public.project_votes;
create policy votes_insert on public.project_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_post());
drop policy if exists votes_delete on public.project_votes;
create policy votes_delete on public.project_votes for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- community read models ----------
-- Internal: one row per listed, unbanned member. Not callable from the API.
create or replace function public.member_stats()
returns table (id uuid, name text, github text, linkedin text, joined timestamptz,
  points bigint, done bigint, stage_no int, learning text, last_active timestamptz)
language sql stable security definer set search_path = '' as $$
  with agg as (
    select p.user_id,
      sum(case when p.status = 'done' then case t.level when 'core' then 10 when 'rec' then 6 else 3 end else 0 end) as points,
      count(*) filter (where p.status = 'done') as done,
      max(p.updated_at) as last_active
    from public.progress p join public.topics t on t.id = p.topic_id group by p.user_id
  )
  select m.id, m.name, m.github, m.linkedin, m.created_at,
    coalesce(a.points, 0), coalesce(a.done, 0),
    coalesce(cur.stage_no,
      (select min(t.stage_no) from public.topics t where t.level = 'core' and not exists (
        select 1 from public.progress p where p.user_id = m.id and p.topic_id = t.id and p.status in ('done', 'skip'))),
      (select max(t.stage_no) from public.topics t)),
    cur.title, a.last_active
  from public.profiles m
  left join agg a on a.user_id = m.id
  left join lateral (
    select t.stage_no, t.title from public.progress p join public.topics t on t.id = p.topic_id
    where p.user_id = m.id and p.status = 'doing' order by p.updated_at desc limit 1
  ) cur on true
  where m.listed and not m.banned
$$;

create or replace function public.leaderboard(page_size int default 50, page_offset int default 0, on_stage int default null)
returns table (rank bigint, id uuid, name text, github text, linkedin text,
  points bigint, done bigint, stage_no int, learning text, joined timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.rank, r.id, r.name, r.github, r.linkedin, r.points, r.done, r.stage_no, r.learning, r.joined
  from (select s.*, row_number() over (order by s.points desc, s.done desc, s.joined, s.id) as rank
        from public.member_stats() s) r
  where on_stage is null or r.stage_no = on_stage
  order by r.rank
  limit least(greatest(page_size, 1), 100) offset greatest(page_offset, 0)
$$;

create or replace function public.community_overview() returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (select * from public.member_stats())
  select jsonb_build_object(
    'members', (select count(*) from s),
    'completed', (select coalesce(sum(done), 0) from s),
    'active_week', (select count(*) from s where last_active > now() - interval '7 days'),
    'projects', (select count(*) from public.projects),
    'stages', (select coalesce(jsonb_object_agg(stage_no, n), '{}') from (select stage_no, count(*) as n from s group by stage_no) g))
$$;

create or replace function public.member_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.profiles where listed and not banned
$$;

revoke execute on function public.member_stats(), public.leaderboard(int, int, int), public.community_overview(),
  public.member_count(), public.can_post(), public.is_admin(), public.handle_new_user(), public.rate_limit(),
  public.count_votes(), public.count_replies() from public, anon, authenticated;
grant execute on function public.leaderboard(int, int, int), public.community_overview(),
  public.can_post(), public.is_admin() to authenticated;
grant execute on function public.member_count() to anon, authenticated;

-- ---------- live chat ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

commit;

-- Make yourself a moderator after your first sign-in (run separately):
-- update public.profiles set is_admin = true where id = (select id from auth.users where email = 'you@example.com');

-- Rollback (destroys all community data):
-- begin;
-- drop trigger if exists on_auth_user_created on auth.users;
-- drop table if exists public.project_replies, public.project_votes, public.projects, public.messages,
--   public.shares, public.private_notes, public.progress, public.topics, public.profiles cascade;
-- drop function if exists public.handle_new_user, public.touch_progress, public.rate_limit, public.count_votes,
--   public.count_replies, public.can_post, public.is_admin, public.member_stats, public.leaderboard,
--   public.community_overview, public.member_count;
-- commit;
