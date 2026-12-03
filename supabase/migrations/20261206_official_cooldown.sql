-- Official versions: a 10-minute wait between changes, and a reason on
-- every change. Run after 20261205_official_switches.sql in the SQL editor.
-- Safe to run more than once.
--
-- After anyone finalizes (publish_official_version) or switches
-- (set_official_version) the official rankings, no admin can do either for
-- 10 minutes. The check runs on the server, inside the same transaction as
-- the change, behind a lock, so two admins can't both get through. The
-- refusal starts with "cooldown:" followed by who made the last change,
-- when (UTC) and the minutes left, which the app turns into "The official
-- rankings were just changed by … at …. You can change them again in X
-- minutes."
--
-- Every change needs a short reason (3–200 characters, e.g. "FY27 counts
-- checked" or "Reverting a mistake"), kept with the version or the switch
-- and shown in Official versions. The old functions without a reason are
-- dropped, so the wait and the reason can't be skipped. Admins only
-- (is_admin()). No keys, passwords or emails in here.

alter table public.official_versions add column if not exists reason text;
alter table public.official_switches add column if not exists reason text;

-- The last finalize or switch: who and when (the bundled original doesn't count).
create or replace function public.official_last_change(out at timestamptz, out by_name text)
language sql
stable
security definer
set search_path = public
as $$
  select at, by_name from (
    select created_at as at, created_by_name as by_name
      from public.official_versions where not is_original
    union all
    select switched_at, switched_by_name from public.official_switches
  ) changes
  order by at desc
  limit 1
$$;
revoke all on function public.official_last_change() from public, anon, authenticated;

-- Raises "cooldown:<name>|<UTC time>|<minutes left>" within 10 minutes of the last change.
create or replace function public.official_check_cooldown()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  last record;
  left_min int;
begin
  -- One change at a time, so the check and the change can't interleave.
  perform pg_advisory_xact_lock(hashtext('norman-flow-official-versions'));
  select * into last from public.official_last_change();
  if last.at is not null and last.at > now() - interval '10 minutes' then
    left_min := greatest(1, ceil(extract(epoch from (last.at + interval '10 minutes' - now())) / 60)::int);
    raise exception 'cooldown:%|%|%',
      coalesce(last.by_name, 'an admin'),
      to_char(last.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      left_min;
  end if;
end;
$$;
revoke all on function public.official_check_cooldown() from public, anon, authenticated;

create or replace function public.official_clean_reason(p_reason text)
returns text
language plpgsql
immutable
as $$
declare
  r text := btrim(coalesce(p_reason, ''));
begin
  if length(r) < 3 then
    raise exception 'Add a short reason, like "FY27 counts checked".';
  end if;
  if length(r) > 200 then
    raise exception 'Keep the reason under 200 characters.';
  end if;
  return r;
end;
$$;

-- The versions without a reason are gone for good.
drop function if exists public.publish_official_version(uuid, text, jsonb, text[]);
drop function if exists public.set_official_version(uuid);

create or replace function public.publish_official_version(
  p_id uuid,
  p_label text,
  p_summary jsonb,
  p_files text[],
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  missing int;
  why text;
begin
  if not public.is_admin() then
    raise exception 'Only City admins can publish official data.';
  end if;
  why := public.official_clean_reason(p_reason);
  perform public.official_check_cooldown();
  if p_files is null or coalesce(array_length(p_files, 1), 0) = 0 then
    raise exception 'No files to publish, so nothing was changed.';
  end if;
  if exists (select 1 from public.official_versions where id = p_id) then
    raise exception 'This version is already published.';
  end if;
  if exists (select 1 from unnest(p_files) f where split_part(f, '/', 1) <> p_id::text) then
    raise exception 'Every file must be in the new version''s folder.';
  end if;
  select count(*) into missing from unnest(p_files) f
  where not exists (
    select 1 from storage.objects o where o.bucket_id = 'official-data' and o.name = f
  );
  if missing > 0 then
    raise exception 'A file is missing, so nothing was published.';
  end if;
  update public.official_versions set is_current = false where is_current;
  insert into public.official_versions (id, created_by, created_by_name, label, summary, files, is_current, reason)
  values (
    p_id,
    auth.uid(),
    (select username from public.profiles where user_id = auth.uid()),
    p_label,
    coalesce(p_summary, '{}'::jsonb),
    p_files,
    true,
    why
  );
  return p_id;
end;
$$;
revoke all on function public.publish_official_version(uuid, text, jsonb, text[], text) from public, anon;
grant execute on function public.publish_official_version(uuid, text, jsonb, text[], text) to authenticated;

create or replace function public.set_official_version(p_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
  target record;
  why text;
begin
  if not public.is_admin() then
    raise exception 'Only City admins can change the official version.';
  end if;
  why := public.official_clean_reason(p_reason);
  select id, label, is_original into target from public.official_versions where id = p_id;
  if not found then
    raise exception 'That version doesn''t exist.';
  end if;
  select id, label into cur from public.official_versions where is_current;
  if cur.id = p_id then
    raise exception 'That version is already the official one.';
  end if;
  perform public.official_check_cooldown();
  update public.official_versions set is_current = false where is_current and id <> p_id;
  update public.official_versions set is_current = true where id = p_id;
  insert into public.official_switches (
    switched_by, switched_by_name, from_version_id, from_label,
    to_version_id, to_label, is_revert_to_original, reason
  ) values (
    auth.uid(),
    (select username from public.profiles where user_id = auth.uid()),
    cur.id, cur.label, target.id, target.label, target.is_original, why
  );
  return p_id;
end;
$$;
revoke all on function public.set_official_version(uuid, text) from public, anon;
grant execute on function public.set_official_version(uuid, text) to authenticated;

notify pgrst, 'reload schema';
