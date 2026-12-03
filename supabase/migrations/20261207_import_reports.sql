-- Import reports: what happened to every row of each file an admin imports
-- (rows used and the segment each went to, rows not used grouped by reason,
-- with the original row numbers from their file). Run after the earlier
-- migrations in the SQL editor. Safe to run more than once.
--
-- Admins only: every policy checks is_admin(). Regular accounts and guests
-- can't read, add or delete reports. Reports are never edited after they're
-- saved, so there is no update policy. The admin's own file is never stored
-- here, only the report about it. No keys, passwords or emails in here.

create table if not exists public.import_reports (
  id uuid primary key,
  created_at timestamptz not null default now(),
  -- Who imported it (null if that account is later deleted; the report stays).
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_by_name text,
  file_name text not null check (length(file_name) between 1 and 300),
  kind text not null check (kind in ('counts', 'crashes')),
  -- Small totals for the list: rows, used, not used, groups.
  summary jsonb not null default '{}'::jsonb,
  -- The full report: columns and rows for "Used" and each reason.
  report jsonb not null
);

-- The name shown is always the importing admin's own username, set here,
-- never taken from the app.
create or replace function public.import_reports_set_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.created_by := auth.uid();
  new.created_by_name := (select username from public.profiles where user_id = auth.uid());
  new.created_at := now();
  return new;
end;
$$;
revoke all on function public.import_reports_set_name() from public, anon, authenticated;

drop trigger if exists import_reports_set_name on public.import_reports;
create trigger import_reports_set_name
  before insert on public.import_reports
  for each row execute function public.import_reports_set_name();

create index if not exists import_reports_created_at on public.import_reports (created_at desc);

alter table public.import_reports enable row level security;

drop policy if exists "Admins read import reports" on public.import_reports;
create policy "Admins read import reports" on public.import_reports
  for select to authenticated using (public.is_admin());

drop policy if exists "Admins add import reports" on public.import_reports;
create policy "Admins add import reports" on public.import_reports
  for insert to authenticated
  with check (public.is_admin() and created_by = auth.uid());

drop policy if exists "Admins delete import reports" on public.import_reports;
create policy "Admins delete import reports" on public.import_reports
  for delete to authenticated using (public.is_admin());

revoke all on public.import_reports from anon;
revoke all on public.import_reports from authenticated;
grant select, insert, delete on public.import_reports to authenticated;

notify pgrst, 'reload schema';
