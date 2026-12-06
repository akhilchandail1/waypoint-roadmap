-- Waypoint: show members on the roadmap. Run after the schema and topic seed files.
-- Makes each listed member's "done" and "learning" topics visible to other signed-in members.
-- Skipped topics, private notes, hidden and banned members are never returned.
begin;

create index if not exists progress_topic_status_idx on public.progress (topic_id, status, updated_at desc);

-- Previews for the whole roadmap in one call.
--   stages: { "<stage_no>": { here, here_count, finished, finished_count } }
--   topics: { "<topic_id>": { done, done_count, doing, doing_count } }
-- A stage is finished when every core and recommended topic is done or skipped, with at least one done.
create or replace function public.roadmap_people(stage_preview int default 12, topic_preview int default 3) returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as materialized (select id, name, stage_no, points from public.member_stats()),
  need as (select stage_no, count(*) as n from public.topics where level <> 'opt' group by stage_no),
  finished as (
    select s.id, s.name, s.points, t.stage_no
    from s
    join public.progress p on p.user_id = s.id and p.status in ('done', 'skip')
    join public.topics t on t.id = p.topic_id and t.level <> 'opt'
    join need on need.stage_no = t.stage_no
    group by s.id, s.name, s.points, t.stage_no, need.n
    having count(*) = need.n and bool_or(p.status = 'done')
  ),
  stage_rows as (
    select k.kind, k.stage_no, k.id, k.name,
      row_number() over (partition by k.kind, k.stage_no order by k.points desc, k.id) as rn,
      count(*) over (partition by k.kind, k.stage_no) as total
    from (select 'here' as kind, stage_no, id, name, points from s
          union all select 'finished', stage_no, id, name, points from finished) k
  ),
  stage_kinds as (
    select stage_no, kind, max(total) as total,
      jsonb_agg(jsonb_build_object('id', id, 'name', name) order by rn)
        filter (where rn <= least(greatest(stage_preview, 0), 24)) as people
    from stage_rows group by stage_no, kind
  ),
  stage_json as (
    select stage_no, jsonb_object_agg(kind, coalesce(people, '[]')) || jsonb_object_agg(kind || '_count', total) as v
    from stage_kinds group by stage_no
  ),
  topic_rows as (
    select p.topic_id, p.status, s.id, s.name,
      row_number() over (partition by p.topic_id, p.status order by p.updated_at desc, s.id) as rn,
      count(*) over (partition by p.topic_id, p.status) as total
    from public.progress p join s on s.id = p.user_id
    where p.status in ('done', 'doing')
  ),
  topic_kinds as (
    select topic_id, status, max(total) as total,
      jsonb_agg(jsonb_build_object('id', id, 'name', name) order by rn)
        filter (where rn <= least(greatest(topic_preview, 0), 6)) as people
    from topic_rows group by topic_id, status
  ),
  topic_json as (
    select topic_id, jsonb_object_agg(status, coalesce(people, '[]')) || jsonb_object_agg(status || '_count', total) as v
    from topic_kinds group by topic_id
  )
  select jsonb_build_object(
    'stages', (select coalesce(jsonb_object_agg(stage_no, v), '{}') from stage_json),
    'topics', (select coalesce(jsonb_object_agg(topic_id, v), '{}') from topic_json))
$$;

-- Everyone who has done, or is learning, one topic.
create or replace function public.topic_people(on_topic text, page_size int default 30, page_offset int default 0)
returns table (id uuid, name text, github text, linkedin text, status text, total bigint)
language sql stable security definer set search_path = '' as $$
  select m.id, m.name, m.github, m.linkedin, p.status, count(*) over ()
  from public.progress p join public.profiles m on m.id = p.user_id
  where p.topic_id = on_topic and p.status in ('done', 'doing') and m.listed and not m.banned
  order by p.status, p.updated_at desc, m.id
  limit least(greatest(page_size, 1), 100) offset greatest(page_offset, 0)
$$;

revoke execute on function public.roadmap_people(int, int), public.topic_people(text, int, int) from public, anon, authenticated;
grant execute on function public.roadmap_people(int, int), public.topic_people(text, int, int) to authenticated;

commit;

-- Rollback:
-- begin;
-- drop function if exists public.roadmap_people(int, int), public.topic_people(text, int, int);
-- drop index if exists public.progress_topic_status_idx;
-- commit;
