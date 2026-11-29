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
