-- Waypoint: project idea forum. Run after the member profile file.
-- Members suggest ideas, support them, say "I'm working on it", and discuss.
begin;

create table if not exists public.project_ideas (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 3 and 100),
  description   text not null check (char_length(btrim(description)) between 10 and 4000),
  support_count int not null default 0,
  builder_count int not null default 0,
  reply_count   int not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists project_ideas_user_idx on public.project_ideas (user_id, created_at);
create index if not exists project_ideas_top_idx on public.project_ideas (support_count desc, id desc);

create table if not exists public.idea_supports (
  idea_id bigint not null references public.project_ideas (id) on delete cascade,
  user_id uuid   not null references public.profiles (id) on delete cascade,
  primary key (idea_id, user_id)
);
create index if not exists idea_supports_user_idx on public.idea_supports (user_id);

create table if not exists public.idea_builders (
  idea_id    bigint not null references public.project_ideas (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  note       text   not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
create index if not exists idea_builders_user_idx on public.idea_builders (user_id);

create table if not exists public.idea_replies (
  id         bigint generated always as identity primary key,
  idea_id    bigint not null references public.project_ideas (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  body       text   not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists idea_replies_idea_idx on public.idea_replies (idea_id, id);
create index if not exists idea_replies_user_idx on public.idea_replies (user_id, created_at);

-- Keeps the counter named in the first argument on the parent idea.
create or replace function public.count_idea() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  execute format('update public.project_ideas set %1$I = %1$I + $1 where id = $2', tg_argv[0])
    using case when tg_op = 'INSERT' then 1 else -1 end,
          case when tg_op = 'INSERT' then new.idea_id else old.idea_id end;
  return null;
end $$;
revoke execute on function public.count_idea() from public, anon, authenticated;

drop trigger if exists idea_supports_count on public.idea_supports;
create trigger idea_supports_count after insert or delete on public.idea_supports for each row execute function public.count_idea('support_count');
drop trigger if exists idea_builders_count on public.idea_builders;
create trigger idea_builders_count after insert or delete on public.idea_builders for each row execute function public.count_idea('builder_count');
drop trigger if exists idea_replies_count on public.idea_replies;
create trigger idea_replies_count after insert or delete on public.idea_replies for each row execute function public.count_idea('reply_count');

drop trigger if exists ideas_rate on public.project_ideas;
create trigger ideas_rate before insert on public.project_ideas for each row execute function public.rate_limit('5', '3600');
drop trigger if exists idea_replies_rate on public.idea_replies;
create trigger idea_replies_rate before insert on public.idea_replies for each row execute function public.rate_limit('20', '300');

revoke all on public.project_ideas, public.idea_supports, public.idea_builders, public.idea_replies from anon, authenticated;
grant select, delete on public.project_ideas, public.idea_replies to authenticated;
grant insert (user_id, title, description) on public.project_ideas to authenticated;
grant insert (user_id, idea_id, body) on public.idea_replies to authenticated;
grant select, delete on public.idea_supports, public.idea_builders to authenticated;
grant insert (user_id, idea_id) on public.idea_supports to authenticated;
grant insert (user_id, idea_id, note) on public.idea_builders to authenticated;

alter table public.project_ideas enable row level security;
alter table public.idea_supports enable row level security;
alter table public.idea_builders enable row level security;
alter table public.idea_replies  enable row level security;

-- Ideas, replies and who is building: members read; authors write; authors and admins delete.
do $$
declare t text;
begin
  foreach t in array array['project_ideas', 'idea_replies', 'idea_builders'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()) and public.can_post())', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()) or public.is_admin())', t || '_delete', t);
  end loop;
end $$;

-- Who supported what stays private; only the total is shown.
drop policy if exists idea_supports_read on public.idea_supports;
create policy idea_supports_read on public.idea_supports for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists idea_supports_insert on public.idea_supports;
create policy idea_supports_insert on public.idea_supports for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_post());
drop policy if exists idea_supports_delete on public.idea_supports;
create policy idea_supports_delete on public.idea_supports for delete to authenticated using (user_id = (select auth.uid()));

commit;

-- Rollback (destroys all ideas):
-- begin;
-- drop table if exists public.idea_replies, public.idea_builders, public.idea_supports, public.project_ideas cascade;
-- drop function if exists public.count_idea();
-- commit;
