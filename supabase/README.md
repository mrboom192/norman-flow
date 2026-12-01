# Optional sign-in (Supabase): setup

Norman Flow works fully without this. Sign-in only adds syncing of saved
versions across devices. Until both environment variables below are set (or if
Supabase can't be reached), the app hides the sign-in button and keeps saved
versions on each device.

What's stored: each saved version (name, date, and its JSON: the files the
user added and the analysis settings) in the `saved_versions` table, each
account's username in the `profiles` table, and the email and password (stored
hashed by Supabase) in Supabase Auth. Nothing else. Row-level security limits
every row to its owner.

People sign in with a username or email, either with a password or a
one-time email link. Username lookups happen only on the server (the
`account-auth` function, step 3b), so a username can never be used to find an
email.

## 1. Create the Supabase project

1. Go to <https://supabase.com> and sign in (or **Start your project**).
2. Click **New project**. Pick your organization, name it `norman-flow`,
   set a database password (save it somewhere safe; the app never uses it),
   choose the region closest to Oklahoma (for example **East US (Ohio)**),
   keep the **Free** plan, and click **Create new project**. Wait about a
   minute for it to finish.

## 2. Create the table and security rules

1. In the left sidebar, click **SQL Editor**, then **New query**.
2. Open `supabase/schema.sql` from this repository, copy all of it, paste it
   into the editor and click **Run**. You should see "Success. No rows
   returned."
3. To check: left sidebar → **Table Editor** → `saved_versions` should be
   listed with the label **RLS enabled**.
4. Already set up before November 30, 2026? Run just the block at the end of
   `schema.sql` that starts "First and last name" once. It adds the optional
   first and last name columns used by the greeting and initials. Until then
   the app works, but names can't be saved.

## 3. Turn on email sign-in (password and links)

1. Left sidebar → **Authentication** → **Sign In / Providers** (on some
   dashboards: **Providers**) → **Email**:
   - **Enable Email provider**: on.
   - **Confirm email**: on (new accounts confirm their address before the
     first sign-in).
   - **Minimum password length**: `8`. **Password requirements**: leave at
     "No required characters" (the app shows a strength hint instead).
   - **Secure email change**: on. Save.
   - Under **User Signups**, **Allow new users to sign up** must be on.
2. Left sidebar → **Authentication** → **URL Configuration**:
   - **Site URL**: your Netlify address, for example
     `https://normanflow.netlify.app`.
   - **Redirect URLs** → **Add URL**, add each of these and save:
     - `https://normanflow.netlify.app/**` (your Netlify address with `/**`)
     - `normanflow://**` (the phone app)
     - `http://localhost:8081/**` (development)

3. Optional wording: **Authentication** → **Emails** → **Templates**. The
   default templates work as they are (they use `{{ .ConfirmationURL }}`). To
   match the app, set the subjects to "Confirm your Norman Flow account"
   (Confirm signup), "Your Norman Flow sign-in link" (Magic Link) and "Reset
   your Norman Flow password" (Reset Password), and add the line "Open this
   link on the device where you use Norman Flow." Keep
   `{{ .ConfirmationURL }}` in each.

The free plan's built-in email sender only allows a few emails an hour. For
regular use, add your own SMTP server under **Authentication** → **Emails**
→ **SMTP Settings**.

## 3b. Deploy the username sign-in function

Signing in with a username (instead of an email) needs one small server
function. Email sign-in works without it.

1. Left sidebar → **Edge Functions** → **Deploy a new function** → **Via
   Editor**.
2. Name it exactly `account-auth`.
3. Replace the sample code with all of `supabase/functions/account-auth/index.ts`
   and click **Deploy function**.
4. Open the function's **Details** (or **Settings**) and turn **off**
   **Verify JWT with legacy secret** ("Enforce JWT verification" on some
   dashboards), then save. The app calls it with the publishable key, which
   isn't a JWT; the function checks usernames itself and never returns
   emails.

With the Supabase CLI instead: `supabase functions deploy account-auth --no-verify-jwt`.

## 4. Copy the two public values

1. Click **Connect** at the top of the project (or **Project Settings** →
   **API Keys**).
2. Copy the **Project URL** (looks like `https://abcdefgh.supabase.co`).
3. Copy the **Publishable key** (starts with `sb_publishable_`). On older
   projects this is the **anon public** key. Both are safe to put in the app.
   Never copy the **secret** / **service_role** key anywhere.

## 5. Add them to Netlify

1. Open <https://app.netlify.com>, click the Norman Flow site.
2. **Site configuration** → **Environment variables** → **Add a variable**
   → **Add a single variable**:
   - Key `EXPO_PUBLIC_SUPABASE_URL`, value: the Project URL. Click
     **Create variable**.
3. Add a second variable the same way:
   - Key `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, value: the publishable key.
4. **Deploys** → **Trigger deploy** → **Deploy site**. The values are built
   into the site at build time, so they only take effect after a new deploy.

## 6. Try it

1. Open the site → **Menu** → **Saved versions** → **Sign in or create an
   account** → **Create account**. Pick a username, enter your email and a
   password twice, tap **Create account**.
2. Open the confirmation email and tap the link. Then sign in with your
   username (or email) and password. Saved versions shows "Signed in as
   <username>".
3. Save a version, then sign in on another device: it shows up there.
4. In Supabase → **Table Editor**: `profiles` has your username and
   `saved_versions` your rows (only you can see them from the app).

Accounts made with a sign-in link before usernames existed are asked to pick
a username (and may add a password) the next time they sign in.

## Development and phone builds

- Local development: put the same two lines in `.env.local` (git-ignored):

  ```
  EXPO_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
  ```

- iOS/Android builds with EAS need the same two variables in the EAS project
  (expo.dev → project → **Environment variables**). Phone sign-in links come
  back through `normanflow://menu`.

## City admins, feedback and the inbox

Run `supabase/migrations/20261201_admin_feedback.sql` in the SQL Editor after
`schema.sql`. Roles are set only in the dashboard (Table Editor → profiles →
role). Details: `docs/admin-setup.md`.

## URL configuration (Authentication → URL Configuration)

- **Site URL:** `https://normanflow.netlify.app`
- **Redirect URLs** (all of these):
  - `https://normanflow.netlify.app/reset-password` (every password reset link)
  - `https://normanflow.netlify.app/menu` (sign-in links and email confirmations on the website)
  - `normanflow://menu` (sign-in links in phone builds)
  - `http://localhost:8081/**` (only while developing)
