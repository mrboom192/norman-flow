-- ===========================================================================
-- Editing a feedback report for 20 minutes after sending (December 1, 2026).
-- Run once in the Supabase SQL editor, after 20261201_admin_feedback.sql.
-- Safe to run again. See docs/admin-setup.md.
--
-- * The sender can change the category, subject, message, location, name,
--   email and photos (still 3 at most) for 20 minutes after sending. The
--   server checks the 20 minutes, so a late edit through the API fails too.
-- * Signed-in senders edit their own reports. Guests edit with the random
--   edit key their device kept; only its SHA-256 hash is stored on the row,
--   so only that device can edit.
-- * Edits go only through edit_feedback(); nobody can change the status by
--   editing. An edit sets edited_at, and a report an admin already read
--   becomes unread again. Admins still can't edit or delete reports.
-- ===========================================================================

alter table public.feedback
  add column if not exists edited_at timestamptz;
alter table public.feedback
  add column if not exists edit_key_hash text
    check (edit_key_hash is null or edit_key_hash ~ '^[0-9a-f]{64}$');

-- Sending: as before, plus a new report can't claim to be edited already.
drop policy if exists "Anyone can send feedback" on public.feedback;
create policy "Anyone can send feedback" on public.feedback
  for insert to anon, authenticated
  with check (
    status = 'new'
    and edited_at is null
    and (user_id is null or user_id = auth.uid())
  );

-- Reading: everything except the edit key's hash (nobody needs it back).
revoke select on public.feedback from authenticated;
grant select (
  id, created_at, user_id, name, email, category, subject, message,
  segment_key, lat, lng, status, photo_paths, edited_at
) on public.feedback to authenticated;

-- How long a report stays editable.
create or replace function public.feedback_edit_window()
returns interval
language sql
immutable
as $$ select interval '20 minutes' $$;

-- The SHA-256 hash of an edit key, as stored on the row (hex).
create or replace function public.feedback_key_hash(key text)
returns text
language sql
immutable
as $$ select encode(sha256(convert_to(key, 'UTF8')), 'hex') $$;

-- Edit a report: the sender only, within 20 minutes of sending. Signed-in
-- senders are matched by their account; guests by their device's edit key.
-- The table's checks (lengths, categories, photos in the report's folder)
-- still apply. Every photo listed must already be uploaded to that folder.
create or replace function public.edit_feedback(
  report_id uuid,
  edit_key text,
  new_category text,
  new_subject text,
  new_message text,
  new_name text,
  new_email text,
  new_segment_key text,
  new_lat double precision,
  new_lng double precision,
  new_photo_paths text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  report public.feedback%rowtype;
begin
  select * into report from public.feedback where id = report_id for update;
  if not found then
    raise exception 'Report not found.' using errcode = 'P0002';
  end if;
  -- coalesce: a guest report has no user_id, and comparing with NULL gives
  -- NULL (which "not" would let through), so anything unknown means no.
  if not coalesce(
    (
      auth.uid() is not null
      and report.user_id is not null
      and report.user_id = auth.uid()
    )
    or (
      edit_key is not null
      and report.edit_key_hash is not null
      and report.edit_key_hash = public.feedback_key_hash(edit_key)
    ),
    false
  ) then
    raise exception 'You can only edit reports you sent.'
      using errcode = '42501';
  end if;
  if now() - report.created_at > public.feedback_edit_window() then
    raise exception 'This report can no longer be edited.'
      using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(coalesce(new_photo_paths, '{}')) as p
    where not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'feedback-photos' and o.name = p
    )
  ) then
    raise exception 'A photo is missing. Please add it again.'
      using errcode = 'P0001';
  end if;
  update public.feedback set
    category = new_category,
    subject = nullif(trim(new_subject), ''),
    message = trim(new_message),
    name = nullif(trim(new_name), ''),
    email = nullif(trim(new_email), ''),
    segment_key = new_segment_key,
    lat = new_lat,
    lng = new_lng,
    photo_paths = coalesce(new_photo_paths, '{}'),
    edited_at = now(),
    -- Already opened by an admin: unread again, so they see the change.
    -- (Archived stays archived; the sender never sets the status.)
    status = case when report.status = 'read' then 'new' else report.status end
  where id = report_id;
end;
$$;

revoke all on function public.edit_feedback(
  uuid, text, text, text, text, text, text, text, double precision,
  double precision, text[]
) from public;
grant execute on function public.edit_feedback(
  uuid, text, text, text, text, text, text, text, double precision,
  double precision, text[]
) to anon, authenticated;

-- Photos added while editing: only into that report's own folder, only
-- within 20 minutes of sending, and only by its sender (a signed-in sender's
-- account; for a guest report, whoever has its random id, which only the
-- sender's device and admins know). The report itself still changes only
-- through edit_feedback() with the right key. Names are 0–9.jpg, so a folder
-- holds at most 10 files however many times photos are swapped.
create or replace function public.feedback_folder_editable(folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.feedback f
    where f.id::text = folder
      and now() - f.created_at <= public.feedback_edit_window()
      and (f.user_id is null or f.user_id = auth.uid())
  );
$$;

revoke all on function public.feedback_folder_editable(text) from public;
grant execute on function public.feedback_folder_editable(text) to anon, authenticated;

drop policy if exists "Senders add photos while editing" on storage.objects;
create policy "Senders add photos while editing" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'feedback-photos'
    and name ~ '^[0-9a-f-]{36}/[0-9]\.(jpg|jpeg|png|webp)$'
    and public.feedback_folder_editable((storage.foldername(name))[1])
  );

notify pgrst, 'reload schema';
