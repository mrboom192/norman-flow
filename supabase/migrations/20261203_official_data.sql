-- Finalize data: City admins publish their uploaded data as the official
-- rankings for everyone. Run after schema.sql and the earlier migrations
-- (SQL editor). Safe to run again.
--
-- official_versions: one row per published dataset. Exactly one row is
-- current; everyone can read it, admins can read all of them. Nobody writes
-- the table directly: only publish_official_version() and
-- set_official_version(), which check is_admin() on the server.
-- official-data (private storage bucket): <version id>/dataset.json (the
-- rankings, segments, wards and crash points the app loads) and
-- <version id>/landing.json (the /landing page's segment list). Everyone can
-- read the current version's folder; admins can read every folder and add
-- files to a folder that isn't published yet.
-- The original FY26 data is the row marked is_original: it has no files,
-- because the apps already bundle it. It is never deleted.

create table if not exists public.official_versions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  created_by_name text,
  label text not null check (char_length(label) between 1 and 120),
  summary jsonb not null default '{}'::jsonb,
  files text[] not null default '{}',
  is_current boolean not null default false,
  is_original boolean not null default false
);

-- At most one current version, and one original.
create unique index if not exists official_versions_one_current
  on public.official_versions (is_current) where is_current;
create unique index if not exists official_versions_one_original
  on public.official_versions (is_original) where is_original;

-- The original FY26 data, current until something is published.
insert into public.official_versions (id, label, is_original, is_current, summary)
select '00000000-0000-4000-8000-00000000f026', 'Original FY26 data', true,
  not exists (select 1 from public.official_versions where is_current),
  '{"years": "FY19–FY26", "segments": 383, "rankedRoads": 119}'::jsonb
where not exists (select 1 from public.official_versions where is_original);

alter table public.official_versions enable row level security;
revoke all on public.official_versions from anon, authenticated;
grant select on public.official_versions to anon, authenticated;

drop policy if exists "Everyone reads the current official version" on public.official_versions;
create policy "Everyone reads the current official version" on public.official_versions
  for select to anon, authenticated using (is_current or public.is_admin());

-- Publish: the files must already be uploaded to the new version's folder.
-- One transaction: the new row is added and made current, or nothing changes.
create or replace function public.publish_official_version(
  p_id uuid,
  p_label text,
  p_summary jsonb,
  p_files text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  missing int;
begin
  if not public.is_admin() then
    raise exception 'Only City admins can publish official data.';
  end if;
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
  insert into public.official_versions (id, created_by, created_by_name, label, summary, files, is_current)
  values (
    p_id,
    auth.uid(),
    (select username from public.profiles where user_id = auth.uid()),
    p_label,
    coalesce(p_summary, '{}'::jsonb),
    p_files,
    true
  );
  return p_id;
end;
$$;
revoke all on function public.publish_official_version(uuid, text, jsonb, text[]) from public, anon;
grant execute on function public.publish_official_version(uuid, text, jsonb, text[]) to authenticated;

-- Make an earlier version (or the original FY26 data) current again.
create or replace function public.set_official_version(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only City admins can change the official version.';
  end if;
  if not exists (select 1 from public.official_versions where id = p_id) then
    raise exception 'That version doesn''t exist.';
  end if;
  update public.official_versions set is_current = false where is_current and id <> p_id;
  update public.official_versions set is_current = true where id = p_id;
  return p_id;
end;
$$;
revoke all on function public.set_official_version(uuid) from public, anon;
grant execute on function public.set_official_version(uuid) to authenticated;

-- Open apps hear about a new current version right away.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public'
         and tablename = 'official_versions'
     ) then
    alter publication supabase_realtime add table public.official_versions;
  end if;
end $$;

-- The private bucket (JSON only, 50 MB a file).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('official-data', 'official-data', false, 52428800, array['application/json'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Whether a storage folder belongs to a published version (any, or current).
-- security definer: guests can only see the current row, but uploads must
-- never land in any published folder.
create or replace function public.official_folder_published(folder text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.official_versions where id::text = folder)
$$;
revoke all on function public.official_folder_published(text) from public;
grant execute on function public.official_folder_published(text) to anon, authenticated;

create or replace function public.official_folder_current(folder text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.official_versions where id::text = folder and is_current)
$$;
revoke all on function public.official_folder_current(text) from public;
grant execute on function public.official_folder_current(text) to anon, authenticated;

drop policy if exists "Everyone reads the current official data" on storage.objects;
create policy "Everyone reads the current official data" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'official-data'
    and (public.is_admin() or public.official_folder_current((storage.foldername(name))[1]))
  );

drop policy if exists "Admins upload new official data" on storage.objects;
create policy "Admins upload new official data" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'official-data'
    and public.is_admin()
    and not public.official_folder_published((storage.foldername(name))[1])
  );

-- Admins can remove files of a version that was never published (a failed
-- finalize); published versions can't be changed or deleted.
drop policy if exists "Admins clean up unpublished official data" on storage.objects;
create policy "Admins clean up unpublished official data" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'official-data'
    and public.is_admin()
    and not public.official_folder_published((storage.foldername(name))[1])
  );
