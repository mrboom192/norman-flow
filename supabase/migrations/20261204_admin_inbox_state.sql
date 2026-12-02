-- Admin Inbox: shared messages, personal inbox state.
--
-- Every message in public.feedback goes to every admin, including admins
-- whose accounts are created later (they see every message back to the
-- first one). Each admin keeps their own state for each message here: read,
-- archived, starred, a private note and deleted. One admin's actions never
-- change another admin's inbox, and nothing here ever deletes the shared
-- message. A missing row means unread, not archived, not starred.
--
-- The shared feedback.status column stays as it is (senders' "My reports"
-- still read it); the admin inbox no longer uses it.
--
-- Safe to run more than once in the Supabase SQL editor. Run it after
-- 20261201_admin_feedback.sql. No keys, passwords or emails in here.

create table if not exists public.feedback_admin_state (
  feedback_id uuid not null
    references public.feedback (id) on delete cascade,
  admin_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  read_at timestamptz,
  archived boolean not null default false,
  starred boolean not null default false,
  note text check (note is null or char_length(note) <= 2000),
  -- In this admin's Deleted (Recently deleted) since this time; restored
  -- when cleared. After 30 days the app stops showing it.
  deleted_at timestamptz,
  -- "Empty deleted": gone from this admin's inbox for good (the row and the
  -- shared message stay).
  purged_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (feedback_id, admin_id)
);

alter table public.feedback_admin_state
  add column if not exists purged_at timestamptz;
alter table public.feedback_admin_state
  add column if not exists updated_at timestamptz not null default now();

create index if not exists feedback_admin_state_admin_idx
  on public.feedback_admin_state (admin_id);

alter table public.feedback_admin_state enable row level security;

-- Only signed-in accounts reach the table at all; the policies then limit an
-- admin to their own rows. Guests have no rights on it.
revoke all on public.feedback_admin_state from anon, authenticated;
grant select, insert, update, delete on public.feedback_admin_state to authenticated;

drop policy if exists "Admins read their own inbox state" on public.feedback_admin_state;
create policy "Admins read their own inbox state" on public.feedback_admin_state
  for select to authenticated
  using (admin_id = auth.uid() and public.is_admin());

drop policy if exists "Admins add their own inbox state" on public.feedback_admin_state;
create policy "Admins add their own inbox state" on public.feedback_admin_state
  for insert to authenticated
  with check (admin_id = auth.uid() and public.is_admin());

drop policy if exists "Admins change their own inbox state" on public.feedback_admin_state;
create policy "Admins change their own inbox state" on public.feedback_admin_state
  for update to authenticated
  using (admin_id = auth.uid() and public.is_admin())
  with check (admin_id = auth.uid() and public.is_admin());

drop policy if exists "Admins remove their own inbox state" on public.feedback_admin_state;
create policy "Admins remove their own inbox state" on public.feedback_admin_state
  for delete to authenticated
  using (admin_id = auth.uid() and public.is_admin());

-- Keep updated_at current.
create or replace function public.touch_feedback_admin_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch_feedback_admin_state on public.feedback_admin_state;
create trigger touch_feedback_admin_state
  before update on public.feedback_admin_state
  for each row execute function public.touch_feedback_admin_state();

-- An admin's changes on one device show on their other devices (Realtime
-- follows the policies above, so each admin only gets their own rows).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public'
         and tablename = 'feedback_admin_state'
     ) then
    alter publication supabase_realtime add table public.feedback_admin_state;
  end if;
end $$;

notify pgrst, 'reload schema';
