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
