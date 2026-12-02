-- Official versions: record every switch (revert to the original FY26 data,
-- or make an earlier version official again): who did it and when. Run after
-- 20261203_official_data.sql in the SQL editor. Safe to run more than once.
--
-- set_official_version() now records the switch in the same transaction
-- that changes the current version: both happen, or nothing changes. Nothing
-- is ever deleted: every published version stays in official_versions, so
-- a newer one can be made official again later. Admins only (is_admin() on
-- the server); nobody writes official_switches directly. No keys, passwords
-- or emails in here.

create table if not exists public.official_switches (
  id bigint generated always as identity primary key,
  switched_at timestamptz not null default now(),
  switched_by uuid references auth.users (id) on delete set null,
  switched_by_name text,
  from_version_id uuid references public.official_versions (id) on delete set null,
  from_label text,
  to_version_id uuid not null references public.official_versions (id) on delete cascade,
  to_label text not null,
  is_revert_to_original boolean not null default false
);

create index if not exists official_switches_time_idx
  on public.official_switches (switched_at desc);

alter table public.official_switches enable row level security;
revoke all on public.official_switches from anon, authenticated;
grant select on public.official_switches to authenticated;

drop policy if exists "Admins read official switches" on public.official_switches;
create policy "Admins read official switches" on public.official_switches
  for select to authenticated using (public.is_admin());

-- Make an earlier version (or the original FY26 data) current again, and
-- record who did it. One transaction.
create or replace function public.set_official_version(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
  target record;
begin
  if not public.is_admin() then
    raise exception 'Only City admins can change the official version.';
  end if;
  select id, label, is_original into target from public.official_versions where id = p_id;
  if not found then
    raise exception 'That version doesn''t exist.';
  end if;
  select id, label into cur from public.official_versions where is_current;
  if cur.id = p_id then
    raise exception 'That version is already the official one.';
  end if;
  update public.official_versions set is_current = false where is_current and id <> p_id;
  update public.official_versions set is_current = true where id = p_id;
  insert into public.official_switches (
    switched_by, switched_by_name, from_version_id, from_label,
    to_version_id, to_label, is_revert_to_original
  ) values (
    auth.uid(),
    (select username from public.profiles where user_id = auth.uid()),
    cur.id, cur.label, target.id, target.label, target.is_original
  );
  return p_id;
end;
$$;
revoke all on function public.set_official_version(uuid) from public, anon;
grant execute on function public.set_official_version(uuid) to authenticated;

notify pgrst, 'reload schema';
