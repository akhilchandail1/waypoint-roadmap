-- Waypoint: public member profile. Run after the roadmap people file.
-- Returns what other signed-in members may see about one member. Hidden members
-- return name and links only; banned or unknown members return null.
begin;

create or replace function public.member_profile(member uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with ranked as (
    select s.*, row_number() over (order by s.points desc, s.done desc, s.joined, s.id) as rank
    from public.member_stats() s
  )
  select jsonb_build_object(
    'id', m.id, 'name', m.name, 'github', m.github, 'linkedin', m.linkedin,
    'joined', m.created_at, 'listed', m.listed,
    'rank', r.rank, 'points', r.points, 'done', r.done, 'stage_no', r.stage_no, 'learning', r.learning,
    'upvotes', (select coalesce(sum(upvote_count), 0) from public.projects where user_id = m.id),
    'stages', case when m.listed then (
      select coalesce(jsonb_object_agg(stage_no, n), '{}') from (
        select t.stage_no, count(*) as n from public.progress p join public.topics t on t.id = p.topic_id
        where p.user_id = m.id and p.status = 'done' and t.level <> 'opt' group by t.stage_no) g) else '{}' end,
    'recent', case when m.listed then (
      select coalesce(jsonb_agg(jsonb_build_object('topic_id', topic_id, 'status', status, 'at', updated_at) order by updated_at desc), '[]') from (
        select topic_id, status, updated_at from public.progress
        where user_id = m.id and status in ('done', 'doing') order by updated_at desc limit 20) x) else '[]' end)
  from public.profiles m left join ranked r on r.id = m.id
  where m.id = member and not m.banned
$$;

revoke execute on function public.member_profile(uuid) from public, anon, authenticated;
grant execute on function public.member_profile(uuid) to authenticated;

commit;

-- Rollback:
-- begin;
-- drop function if exists public.member_profile(uuid);
-- commit;
