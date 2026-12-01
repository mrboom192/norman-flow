-- ===========================================================================
-- City admins, citizen feedback and the admin inbox (December 1, 2026).
-- Run once in the Supabase SQL editor, after supabase/schema.sql. Safe to run
-- again. See docs/admin-setup.md.
--
-- Admins get exactly two extra powers:
--   1. their own V/C watch line (profiles.watch_line), which only changes
--      what they see; everyone else sees 0.80;
--   2. the feedback inbox: read feedback and photos, and change a message's
--      status (new / read / archived). They can't delete feedback.
-- Roles are set only by the project owner in the Supabase dashboard
-- (Table Editor → profiles → role). Nobody can change a role from the app or
-- the API, admins included.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Roles and the admin watch line
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists role text not null default 'user'
    check (role in ('user', 'admin'));
alter table public.profiles
  add column if not exists watch_line numeric(3, 2)
    check (watch_line is null or (watch_line >= 0.05 and watch_line <= 1.50));

-- True when the signed-in user's profile has role = 'admin'. Used by every
-- admin-only policy. security definer so it can read the profile row while
-- other policies are being checked.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Guards on profile writes made through the app or the API (the anon and
-- authenticated roles). The dashboard, the SQL editor and server functions
-- run as other roles and aren't affected, so the project owner can still set
-- roles there.
--   * Nobody can give themselves a role or change one: a new profile is
--     always 'user', and role can't change on update.
--   * Only admins can set watch_line (their own; the update policy already
--     limits everyone to their own row).
-- security invoker (the default): current_user must be the caller's role.
create or replace function public.guard_profile_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.role is distinct from 'user' then
      raise exception 'Roles are set by the project owner only.'
        using errcode = '42501';
    end if;
    if new.watch_line is not null then
      raise exception 'Only City admins can set a watch line.'
        using errcode = '42501';
    end if;
    return new;
  end if;
  if new.role is distinct from old.role then
    raise exception 'Roles are set by the project owner only.'
      using errcode = '42501';
  end if;
  if new.watch_line is distinct from old.watch_line and not public.is_admin() then
    raise exception 'Only City admins can set a watch line.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_write on public.profiles;
create trigger guard_profile_write
  before insert or update on public.profiles
  for each row execute function public.guard_profile_write();

-- ---------------------------------------------------------------------------
-- Feedback from citizens (guests and signed-in users)
-- ---------------------------------------------------------------------------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid()
    references auth.users (id) on delete set null,
  name text check (name is null or char_length(name) <= 80),
  email text check (email is null or char_length(email) <= 200),
  category text not null
    check (category in ('road', 'traffic', 'data', 'other')),
  subject text check (subject is null or char_length(subject) <= 120),
  message text not null
    check (char_length(trim(message)) between 1 and 2000),
  segment_key text check (segment_key is null or char_length(segment_key) <= 80),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  status text not null default 'new'
    check (status in ('new', 'read', 'archived')),
  photo_paths text[] not null default '{}'
);

-- Photos live in the message's own folder: "<feedback id>/<n>.jpg", 3 at most.
create or replace function public.feedback_paths_ok(paths text[], folder uuid)
returns boolean
language sql
immutable
as $$
  select coalesce(cardinality(paths), 0) <= 3
    and coalesce(
      (select bool_and(p ~ ('^' || folder::text || '/[0-9]\.(jpg|jpeg|png|webp)$'))
       from unnest(paths) as p),
      true
    );
$$;

alter table public.feedback
  drop constraint if exists feedback_photo_paths_ok;
alter table public.feedback
  add constraint feedback_photo_paths_ok
    check (public.feedback_paths_ok(photo_paths, id));

create index if not exists feedback_created_at_idx
  on public.feedback (created_at desc);
create index if not exists feedback_user_id_idx
  on public.feedback (user_id, created_at desc);

alter table public.feedback enable row level security;

-- Table rights: anyone may add; admins may read and change the status only;
-- nobody may delete (no delete right and no delete policy).
revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to anon, authenticated;
grant select on public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;

-- Anyone can send. A new message always starts unread, and a signed-in
-- sender can only send as themselves (guests send with no user).
drop policy if exists "Anyone can send feedback" on public.feedback;
create policy "Anyone can send feedback" on public.feedback
  for insert to anon, authenticated
  with check (
    status = 'new'
    and (user_id is null or user_id = auth.uid())
  );

-- Admins read everything; a signed-in sender can read their own messages
-- ("My reports"). Guests can't read any feedback.
drop policy if exists "Admins read feedback" on public.feedback;
create policy "Admins read feedback" on public.feedback
  for select to authenticated using (public.is_admin());

drop policy if exists "Senders read their own feedback" on public.feedback;
create policy "Senders read their own feedback" on public.feedback
  for select to authenticated using (user_id = auth.uid());

-- Admins change the status (the only column anyone may update).
drop policy if exists "Admins change feedback status" on public.feedback;
create policy "Admins change feedback status" on public.feedback
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Spam limit for signed-in senders: 10 messages a day per account (the app
-- also waits a minute between sends and allows 5 a day per device).
create or replace function public.limit_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null and (
    select count(*) from public.feedback
    where user_id = new.user_id and created_at > now() - interval '1 day'
  ) >= 10 then
    raise exception 'Daily feedback limit reached. Please try again tomorrow.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_feedback on public.feedback;
create trigger limit_feedback
  before insert on public.feedback
  for each row execute function public.limit_feedback();

-- New feedback reaches the admin inbox without reloading (Realtime respects
-- the policies above, so only admins receive it).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'feedback'
     ) then
    alter publication supabase_realtime add table public.feedback;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Feedback photos: a private storage bucket
-- ---------------------------------------------------------------------------
-- Images only (JPEG, PNG, WebP), 2 MB each. Private: only admins can read,
-- through short-lived signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedback-photos', 'feedback-photos', false, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- A folder is open for uploads while no feedback has been sent with its id
-- and it holds fewer than 3 photos. security definer: senders can't read the
-- feedback table or the bucket themselves.
create or replace function public.feedback_folder_open(folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and not exists (
      select 1 from public.feedback where id::text = folder
    )
    and (
      select count(*) from storage.objects
      where bucket_id = 'feedback-photos'
        and (storage.foldername(name))[1] = folder
    ) < 3;
$$;

revoke all on function public.feedback_folder_open(text) from public;
grant execute on function public.feedback_folder_open(text) to anon, authenticated;

drop policy if exists "Anyone uploads feedback photos" on storage.objects;
create policy "Anyone uploads feedback photos" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'feedback-photos'
    and name ~ '^[0-9a-f-]{36}/[0-9]\.(jpg|jpeg|png|webp)$'
    and public.feedback_folder_open((storage.foldername(name))[1])
  );

drop policy if exists "Admins read feedback photos" on storage.objects;
create policy "Admins read feedback photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'feedback-photos' and public.is_admin());

-- No update or delete policies: photos can't be replaced or removed from the
-- app, by anyone.

notify pgrst, 'reload schema';
