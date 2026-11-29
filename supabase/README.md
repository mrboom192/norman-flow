# Optional sign-in (Supabase): setup

Norman Flow works fully without this. Sign-in only adds syncing of saved
versions across devices. Until both environment variables below are set (or if
Supabase can't be reached), the app hides the sign-in button and keeps saved
versions on each device.

What's stored: each saved version (name, date, and its JSON: the files the
user added and the analysis settings) in the `saved_versions` table, and the
user's email in Supabase Auth. Nothing else. Row-level security limits every
row to its owner.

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

## 3. Turn on email-link sign-in

1. Left sidebar → **Authentication** → **Sign In / Providers** (on some
   dashboards: **Providers**). Make sure **Email** is enabled. Magic links
   use it; no password setup is needed.
2. Left sidebar → **Authentication** → **URL Configuration**:
   - **Site URL**: your Netlify address, for example
     `https://norman-flow.netlify.app`.
   - **Redirect URLs** → **Add URL**, add each of these and save:
     - `https://norman-flow.netlify.app/**` (your Netlify address with `/**`)
     - `normanflow://**` (the phone app)
     - `http://localhost:8081/**` (development)

The free plan's built-in email sender only allows a few emails an hour. For
regular use, add your own SMTP server under **Authentication** → **Emails**
→ **SMTP Settings**.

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

1. Open the site → **Menu** → **Saved versions** → **Sign in to sync across
   devices**, enter your email, tap **Email me a sign-in link**.
2. Open the email on the same device and tap the link. You return to Menu,
   signed in, with your email at the top of Saved versions. If that device
   had saved versions, you're asked whether to copy them to your account.
3. Save a version, then sign in with the same email on another device: it
   shows up there.
4. In Supabase → **Table Editor** → `saved_versions` you'll see the rows
   (only you can see them from the app).

## Development and phone builds

- Local development: put the same two lines in `.env.local` (git-ignored):

  ```
  EXPO_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
  ```

- iOS/Android builds with EAS need the same two variables in the EAS project
  (expo.dev → project → **Environment variables**). Phone sign-in links come
  back through `normanflow://menu`.
