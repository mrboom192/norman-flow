-- Official road changes: a road type change (construction or lane changes)
-- that a City admin made official, so everyone sees it, labeled "Official
-- road change". Run after 20261206_official_cooldown.sql in the SQL editor.
-- Safe to run more than once.
--
-- Everyone (guests too) reads the active changes. Nobody writes the table
-- directly: admins (is_admin()) publish or remove a change through the two
-- functions below, which need a reason (3–200 characters) and share the
-- official rankings' 10-minute wait (a finalize, a switch, or a road change
-- publish or removal starts it). Every publish and removal stays in the
-- table as history (removed rows keep who removed them, when and why).
-- People's own what-if changes stay on their device and never reach here.
-- No keys, passwords or emails in here.
--
-- This file replaces official_last_change() from 20261206. If you ever run
-- 20261206 again, run this file again after it.

create table if not exists public.official_road_changes (
  id uuid primary key default gen_random_uuid(),
  segment_id text not null check (length(segment_id) between 1 and 120),
  road_type text not null check (road_type in (
    '2-lane arterial',
    '3-lane arterial (2 lanes + center turn lane)',
    '4-lane arterial, undivided',
    '4-lane arterial, divided',
    '5-lane arterial',
    '6-lane arterial, undivided',
    '6-lane arterial, divided',
    'one-way per lane'
  )),
  lanes int check (lanes is null or lanes between 1 and 6),
  change_reason text check (change_reason is null or length(change_reason) <= 200),
  start_date date,
  end_date date,
  reason text not null,
  published_by uuid,
  published_by_name text,
  published_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid,
  removed_by_name text,
  remove_reason text,
  check (end_date is null or start_date is null or end_date >= start_date),
  check ((road_type = 'one-way per lane') = (lanes is not null))
);
-- One active official change per segment.
create unique index if not exists official_road_changes_active
  on public.official_road_changes (segment_id) where removed_at is null;

alter table public.official_road_changes enable row level security;
drop policy if exists "Everyone reads official road changes" on public.official_road_changes;
create policy "Everyone reads official road changes"
  on public.official_road_changes for select
  to anon, authenticated
  using (true);
-- No insert, update or delete policies: changes go through the functions.
revoke insert, update, delete on public.official_road_changes from anon, authenticated;
grant select on public.official_road_changes to anon, authenticated;

-- Realtime, so open apps pick up a change (ignore if it's already added).
do $$
begin
  alter publication supabase_realtime add table public.official_road_changes;
exception when duplicate_object or undefined_object then null;
end $$;

-- The last change of the official rankings now includes road changes.
create or replace function public.official_last_change(out at timestamptz, out by_name text)
language sql
stable
security definer
set search_path = public
as $$
  -- Inner names differ from the out parameters, so the order is by the real time.
  select c.t, c.who from (
    select created_at as t, created_by_name as who
      from public.official_versions where not is_original
    union all
    select switched_at, switched_by_name from public.official_switches
    union all
    select published_at, published_by_name from public.official_road_changes
    union all
    select removed_at, removed_by_name from public.official_road_changes where removed_at is not null
  ) c
  order by c.t desc nulls last
  limit 1
$$;
revoke all on function public.official_last_change() from public, anon, authenticated;

create or replace function public.publish_road_change(
  p_segment_id text,
  p_road_type text,
  p_lanes int,
  p_change_reason text,
  p_start date,
  p_end date,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  why text;
  new_id uuid;
  who text := (select username from public.profiles where user_id = auth.uid());
begin
  if not public.is_admin() then
    raise exception 'Only City admins can make a road change official.';
  end if;
  why := public.official_clean_reason(p_reason);
  perform public.official_check_cooldown();
  -- A new official change on the same segment replaces the old one (kept as history).
  update public.official_road_changes
     set removed_at = now(), removed_by = auth.uid(), removed_by_name = who,
         remove_reason = 'Replaced: ' || why
   where segment_id = p_segment_id and removed_at is null;
  insert into public.official_road_changes (
    segment_id, road_type, lanes, change_reason, start_date, end_date,
    reason, published_by, published_by_name
  ) values (
    p_segment_id, p_road_type,
    case when p_road_type = 'one-way per lane' then p_lanes else null end,
    nullif(btrim(coalesce(p_change_reason, '')), ''),
    p_start, p_end, why, auth.uid(), who
  ) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.publish_road_change(text, text, int, text, date, date, text) from public, anon;
grant execute on function public.publish_road_change(text, text, int, text, date, date, text) to authenticated;

create or replace function public.remove_official_road_change(p_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  why text;
begin
  if not public.is_admin() then
    raise exception 'Only City admins can remove an official road change.';
  end if;
  why := public.official_clean_reason(p_reason);
  if not exists (select 1 from public.official_road_changes where id = p_id and removed_at is null) then
    raise exception 'That official road change isn''t active.';
  end if;
  perform public.official_check_cooldown();
  update public.official_road_changes
     set removed_at = now(), removed_by = auth.uid(),
         removed_by_name = (select username from public.profiles where user_id = auth.uid()),
         remove_reason = why
   where id = p_id;
  return p_id;
end;
$$;
revoke all on function public.remove_official_road_change(uuid, text) from public, anon;
grant execute on function public.remove_official_road_change(uuid, text) to authenticated;

notify pgrst, 'reload schema';
