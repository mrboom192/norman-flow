# Norman Flow test list

Norman Flow ships as the website and its home-screen install (PWA) only; there
are no App Store or Play Store builds. Run before each release. "Automated" items run with `npm test`; the rest are
checked by hand. Last full pass: November 30, 2026 (results below).

## Numbers (automated: `__tests__/fy27-flow.test.ts`, `insight-pages.test.ts`)
- [x] 119 ranked, 1 over capacity (Lindsey St, Berry Rd → Jenkins Ave, V/C 1.06), 5 on the watch list (V/C 0.80+), 12th Ave NE/SE (Alameda St → Robinson St) #1 citywide combined.
- [x] Home tiles, Rankings ward summary, tours and PDFs read these from the loaded data.

## Data flow (automated: `fy27-flow.test.ts`, `saved-versions.test.ts`)
- [x] Upload FY27-style results: new numbers, What changed, ↑/↓ arrows, one "Updated" date.
- [x] Restore original rankings: back to 119 / 1 / 5, arrows the other way, "Restored" date.
- [x] Save a version, restore, open the version again.
- [ ] By hand: upload the real FY27 files from the import screen (needs the files and a file picker).

## Tours (browser, phone size)
- [x] Short tour: 5 of 5 steps, each opens its screen and highlights its part.
- [x] Presentation tour: 32 of 32 steps; Finish tour, Back, Next, "Step X of Y" and the step list.
- [x] Detailed tour: 58 of 58 steps; the intro popup first (Start tour / Cancel).
- [x] Finishing mid-way offers Resume tour in Menu → Help.

## Every app color, dark mode, presenting mode (browser, axe color-contrast)
- [x] Home, Rankings, Menu and a road page in all 11 app colors, light and dark: no text under 4.5:1.
- [x] Presenting mode in Navy, Yellow, White and Black, light and dark: no text under 4.5:1.
- [x] Tab pill, header text, chips, switches, rows and outlines: `app-color-highlights.test.ts`.

## Accessibility
- [x] Every button, link, switch and tab on 15 screens has a screen reader name (scan) and axe WCAG 2.2 AA finds no violations.
- [x] Keyboard only (desktop): Tab moves focus with a visible 3px outline; Enter/Space press; Esc closes sheets and dialogs and returns focus.
- [x] Nothing relies on color alone: status pills say "Over capacity · 1.06", map legends are labeled ("Segment length:"), charts have "View as table".
- [ ] Narrator on Windows: same screens. Needs a Windows PC.

## Features (browser)
- [x] Rankings and the map reopen on the last ward and ranking (Ward 7 · Combined after a reload).
- [x] Save as PDF: every row, ties marked, "Page X of Y"; "PDF downloaded."
- [x] Share a road: copies the link on computers ("Link copied."); share sheet on phones.
- [x] Compare two roads: side by side, plain-language line, swap and clear.
- [x] Ward summary: each line opens its road or list.
- [x] Offline: "Offline: showing saved data." appears and clears with the connection; links show "Needs an internet connection…".
- [x] Presenting mode: larger text and map lines, PDF/Download/Share/Compare hidden, "Presenting" tag.

## Layout (browser)
- [x] Desktop: collapse the side menu to an icon rail and open it again; it stays collapsed on every screen and after a reload.
- [x] Desktop map: hide and show the Explore Norman panel; remembered after a reload; the map's buttons stay.
- [x] Phone Rankings: no dots on the toolbar buttons and nothing overlapping the chips row.
- [x] Home greeting ("Welcome to Norman Flow" as a guest) with the small logo and name; Rankings, Chatbot and Menu keep their titles.
- [x] Help (?) and account buttons, both 46×46, on the right of every main header (phone and desktop); presenting mode keeps only Help. axe color-contrast: 0 failures in all 11 app colors, light and dark, and presenting mode.

- [x] Welcome: the X at the top right and Skip for now both ask "Skip the tour?" before going Home.
- [x] Home: greeting, dataset line, centered map with the legend below it, three key cards (119 / 1 / 5), At a glance and More about this data; Data in this analysis (Menu) shows the six cards with the same numbers.
- [x] Rankings: At a glance opens the summary page for the selected scope (back button, ward picker, tappable rows); Sort → Show status labels hides all pills and is remembered.
- [x] Focus rings: none after a tap; Tab shows a full ring on the filter buttons (not clipped).
- [x] Settings: Appearance first (App color, Font, Text size dropdowns), Presenting mode last; Easy-read shows Atkinson Hyperlegible; 11 colors in the new order.
- [x] Home map card: rounded, inside the margins, legend inside; a scroll over the map scrolls the page (browser).
- [ ] Real iPhone: one finger over the Home map scrolls the page; a tap opens the full map.
- [ ] Real iPhone (with and without the Dynamic Island): the full map's top controls and side column sit 12–16px below the status strip.
- [ ] Real iPhone (iOS 26), Safari tab and home-screen app: scroll Welcome, Menu and Rankings; the status bar is solid header color with a hard edge, no fade.

## Accounts (by hand, needs real email)
- [x] One popup at a time (automated: `account-prompts.test.tsx`): reset link → only "Set a new password" (+ username when missing); no username → only "Pick a username" with a required password.
- [ ] Sign up with a username and password; confirm the email.
- [ ] Suggest a strong password on sign up, change password and reset: both fields fill, Copy works, and iCloud Keychain / Google Password Manager / 1Password offer to save it with the username.
- [ ] Sign in with the username, then with the email; wrong password shows one plain message.
- [ ] Forgot password: the reset email arrives and Set a new password works.
- [ ] Run the November 30 name SQL (end of `supabase/schema.sql`), then on the account page save a first and last name: Home says "Hi, <first name>" and the header shows the initials.
- [ ] Open the account page from the "Signed in as" row in Menu → Account and in the account sheet (chevron).
- [ ] Change the email on the account page: the confirmation email arrives, and after opening it the page shows the new email.
- [ ] Change the username on the account page: a name another account uses shows "Username taken" (any letter case).
- [x] Sign out asks "Sign out now?"; Delete account asks twice and only the red Delete account deletes (automated: `account-rankings-options.test.tsx`, `guest-signout.test.tsx`).
- [ ] Sign out shows "Signed out."; device versions stay; signing back in brings back account versions, the ward and ranking, ward names and colors.

## Install (by hand)
- [ ] iPhone home-screen install: the header color reaches behind the clock, at the top and while scrolling, in every app color.
- [ ] Android and desktop install from the browser's Install prompt.
