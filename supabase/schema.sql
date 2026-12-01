-- Norman Flow: saved versions synced to a signed-in account.
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It stores only each saved version (name, date, and the version's JSON).
-- The user's email lives in Supabase Auth; nothing else is stored.

create table if not exists public.saved_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  saved_at timestamptz not null default now(),
  -- The version itself: the files the user added and the analysis settings.
  data jsonb not null
);

create index if not exists saved_versions_user_idx
  on public.saved_versions (user_id, saved_at desc);

-- Row-level security: each person can only see and change their own rows.
alter table public.saved_versions enable row level security;

drop policy if exists "Read own versions" on public.saved_versions;
create policy "Read own versions" on public.saved_versions
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Add own versions" on public.saved_versions;
create policy "Add own versions" on public.saved_versions
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Rename own versions" on public.saved_versions;
create policy "Rename own versions" on public.saved_versions
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Delete own versions" on public.saved_versions;
create policy "Delete own versions" on public.saved_versions
  for delete to authenticated using (auth.uid() = user_id);

-- "Delete my account and saved versions": removes the signed-in user from
-- Supabase Auth; their saved versions go with it (on delete cascade).
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Accounts with usernames (added November 29, 2026). Safe to run again.
-- ---------------------------------------------------------------------------

-- One username per account. Stored lowercase; 3–20 letters, numbers or _.
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid()
    references auth.users (id) on delete cascade,
  username text not null unique
    check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

-- Row-level security: each person can only read and change their own row.
alter table public.profiles enable row level security;

drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Add own profile" on public.profiles;
create policy "Add own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Change own profile" on public.profiles;
create policy "Change own profile" on public.profiles
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Create account: the username chosen in the app arrives as sign-up
-- metadata and becomes the profile row here, before the email is confirmed.
-- If someone took the name a moment earlier, sign-up fails and the app says so.
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  if wanted is not null and wanted <> '' then
    insert into public.profiles (user_id, username) values (new.id, wanted);
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- "Is this username taken?" while typing. Answers yes or no only; it never
-- returns an email or any other account detail.
create or replace function public.username_available(wanted text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select lower(trim(wanted)) ~ '^[a-z0-9_]{3,20}$'
    and not exists (
      select 1 from public.profiles where username = lower(trim(wanted))
    );
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Username → email, for the sign-in server function only. Nobody using the
-- app can call this: only the server's secret key (service_role) can.
create or replace function public.email_for_username(wanted text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where p.username = lower(trim(wanted));
$$;

revoke all on function public.email_for_username(text) from public, anon, authenticated;
grant execute on function public.email_for_username(text) to service_role;

-- ---------------------------------------------------------------------------
-- First and last name (added November 30, 2026). Safe to run again.
-- ---------------------------------------------------------------------------
-- Optional, used only for the app's greeting and the initials button. Private:
-- the profiles policies above let each person read and change only their own
-- row, so nobody else ever sees them.
alter table public.profiles
  add column if not exists first_name text
    check (first_name is null or char_length(first_name) <= 40);
alter table public.profiles
  add column if not exists last_name text
    check (last_name is null or char_length(last_name) <= 40);
-- Make the API see the new columns right away.
notify pgrst, 'reload schema';

-- Usernames: one per account and unique regardless of case. The column is
-- already unique and stored lowercase (the check above); this index also
-- guards against mixed-case values, so two people can never hold the same
-- name, even if they choose it at the same moment.
create unique index if not exists profiles_username_lower_key
  on public.profiles (lower(username));

-- ---------------------------------------------------------------------------
-- Chats (added November 30, 2026). Safe to run again.
-- ---------------------------------------------------------------------------
-- The Chatbot keeps each signed-in user's conversations: a title (the first
-- question), the dates and the messages (questions and answers only; never
-- passwords or anything else). Row-level security: each person can read,
-- add, change and delete only their own chats. Deleting the account deletes
-- its chats (on delete cascade).
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chats_user_updated_idx
  on public.chats (user_id, updated_at desc);
alter table public.chats enable row level security;
drop policy if exists "Read own chats" on public.chats;
create policy "Read own chats" on public.chats
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Add own chats" on public.chats;
create policy "Add own chats" on public.chats
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Change own chats" on public.chats;
create policy "Change own chats" on public.chats
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Delete own chats" on public.chats;
create policy "Delete own chats" on public.chats
  for delete to authenticated using (auth.uid() = user_id);
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Home preferences ("For you" on Home): pinned roads and wards, the last
-- three road pages opened and whether the section is hidden. One row per
-- account; row-level security limits every query to the user's own row.
-- Safe to run more than once.
create table if not exists public.home_prefs (
  user_id uuid primary key default auth.uid()
    references auth.users (id) on delete cascade,
  pins jsonb not null default '[]'::jsonb,
  recent jsonb not null default '[]'::jsonb,
  for_you_hidden boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.home_prefs enable row level security;
drop policy if exists "Read own home prefs" on public.home_prefs;
create policy "Read own home prefs" on public.home_prefs
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Add own home prefs" on public.home_prefs;
create policy "Add own home prefs" on public.home_prefs
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Change own home prefs" on public.home_prefs;
create policy "Change own home prefs" on public.home_prefs
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Delete own home prefs" on public.home_prefs;
create policy "Delete own home prefs" on public.home_prefs
  for delete to authenticated using (auth.uid() = user_id);
notify pgrst, 'reload schema';
