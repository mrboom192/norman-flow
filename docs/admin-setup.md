# City admins, feedback and the inbox: setup

## 1. Run the SQL once

In the Supabase dashboard, open **SQL Editor → New query**, paste the whole
of `supabase/migrations/20261201_admin_feedback.sql`, and run it. It's safe to
run again. It needs `supabase/schema.sql` to have been run first (it already
has been if sign-in works). It adds:

- `profiles.role` (`'user'` by default, or `'admin'`) and
  `profiles.watch_line` (empty, or 0.05–1.50).
- `is_admin()`: true when the signed-in person's profile has
  `role = 'admin'`. Every admin-only rule uses it.
- A guard on profile changes from the app or the API: nobody can set or
  change a role (admins included), and only admins can set a watch line.
- The `feedback` table: anyone can send; only admins can read and change a
  message's status (new, read, archived); nobody can delete. A signed-in
  sender can read their own messages ("My reports"). At most 10 messages a
  day per account.
- The private `feedback-photos` bucket: images only (JPEG, PNG, WebP), 2 MB
  each, 3 per message. Anyone can upload into a new message's folder; only
  admins can see photos, through short-lived links.
- Realtime for `feedback`, so new messages reach the inbox without reloading.

## 1b. Editing for 20 minutes (run this one too)

Run `supabase/migrations/20261202_feedback_edits.sql` the same way, after
the first file. It lets senders edit a report for 20 minutes after sending:

- `feedback.edited_at` (when the sender last edited it) and
  `feedback.edit_key_hash` (the SHA-256 hash of a guest's edit key; the key
  itself stays on the guest's device, and nobody can read the hash back).
- `edit_feedback(...)`: the only way to edit. It checks the sender (their
  account, or a guest's device key) and that the report is at most 20
  minutes old, on the server. It can't change the status; a report an admin
  already opened becomes unread again.
- Photos added while editing go only into that report's folder, only within
  20 minutes.

Until it runs, sending still works; those reports just can't be edited.

## 1c. Finalize data (official versions)

Run `supabase/migrations/20261203_official_data.sql` the same way, after the
two files above. It lets admins publish their uploaded data as the official
rankings for everyone (Menu → Account → Admin → Finalize data):

- `official_versions`: one row per published version (who published it,
  when, a label like "FY2027 counts + 2027 crashes", summary numbers, its
  files) with exactly one current. It starts with the "Original FY26 data"
  row (no files: the apps bundle it), which is never deleted.
- Everyone can read the current version; admins can read every version.
  Nobody writes the table directly: `publish_official_version(...)` and
  `set_official_version(...)` check `is_admin()` on the server. Publishing
  fails, and changes nothing, unless every file is already uploaded.
- The private `official-data` bucket (JSON only, 50 MB a file): each
  version's `dataset.json` and `landing.json`. Everyone can read the current
  version's folder; admins can add files only to a folder that isn't
  published yet, and can remove files only from such a folder (a failed
  finalize). Published versions can't be changed or deleted.
- Realtime for `official_versions`, so open apps switch within seconds.

Until it runs, everyone keeps the bundled FY26 data and the Admin section
says "No versions found."

## 1d. Each admin's own inbox (run this one too)

Run `supabase/migrations/20261204_admin_inbox_state.sql` the same way (SQL
editor, paste, Run), after the files above. It's safe to run more than once.
It adds `public.feedback_admin_state`: each admin's own read, archived,
starred, note and deleted state for each message. Every admin sees every
message (including admins added later); one admin's actions never change
another admin's inbox, and the shared messages are never deleted. Until it's
run, the Inbox shows "Database setup incomplete: run
supabase/migrations/20261204_admin_inbox_state.sql".

## 1e. Reverting official versions (run this one too)

Run `supabase/migrations/20261205_official_switches.sql` the same way, after
`20261203_official_data.sql`. It's safe to run more than once. It records
every switch between official versions (reverting to the original FY26 data,
or making an earlier version official again): who did it and when, shown in
Account → Official versions. The switch and the record happen in one step,
or nothing changes. Until it's run, switching still works but nothing is
recorded.

## 1f. A 10-minute wait and a reason (run this one too)

Run `supabase/migrations/20261206_official_cooldown.sql` in the SQL editor
after 1e. It's safe to run twice.

- After anyone finalizes or switches the official version, no admin can do
  either for 10 minutes. The server checks this inside
  `publish_official_version` and `set_official_version`, behind a lock, so it
  can't be skipped from the app. The app shows "The official rankings were
  just changed by … at …. You can change them again in X minutes."
- Every finalize and switch needs a short reason (3–200 characters), saved
  with the version or switch and shown in Official versions.
- The old functions without a reason are dropped. Until this file is run,
  the app falls back to the old functions (no wait, no reason saved).

## 1g. Import reports (run this one too)

In the SQL editor, run `supabase/migrations/20261207_import_reports.sql` (safe to run more than once). It adds `public.import_reports`: one report per imported traffic count or crash file, with every row used (and the segment it went to) and every row not used, grouped by reason, with the row numbers from the admin's file. Only admins can read, add or delete reports (`is_admin()` on every rule); the importing admin's name is set by the database. The file itself is never stored.

Until it's run, imports still work: their reports are kept on that device until the app is closed, and Menu → Update data → Import reports says the database update is needed.

## 2. Make someone an admin

Roles are set **only by the project owner, in the Supabase dashboard**. The
app has no way to make or remove admins, and admins can't change roles.

1. The person creates an account in the app (Menu → Account → Create
   account).
2. In the Supabase dashboard, open **Table Editor → profiles**, find their
   row (by username), and set **role** to `admin`. Save.

Or, in the SQL editor, by their email:

```sql
update public.profiles
set role = 'admin'
where user_id = (select id from auth.users where email = '<CITY EMAIL>');
```

To remove admin, set `role` back to `user` the same way. The person sees the
change the next time they sign in or reload the app.

## 3. What admins can do

Admins have exactly two extra powers, and nothing else:

1. **Their own watch line** (Settings → Admin, or the top of the Watch list).
   It only changes their own view: lists, counts, labels, the map filter, the
   chart line, PDFs and the chatbot's context. Everyone else, and guests,
   always see 0.80.
2. **The Inbox** (Menu → Inbox): read feedback and its photos, mark messages
   read or unread, archive them, and reply by email when the sender left one.
   Admins can't delete feedback.

Admins can't edit rankings, data files, capacities, other people's settings,
app content or other users.

## Checks

The rules are tested on a real Postgres (PGlite) in
`__tests__/supabase-rls.test.ts`, as direct API calls would run them.
