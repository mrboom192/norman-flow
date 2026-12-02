// Home's "For you" settings in the account (table `public.home_prefs`,
// created by the "Home preferences" SQL in supabase/schema.sql): pinned roads
// and wards, recently viewed road pages and whether the section is hidden.
// Row-level security limits every query to the signed-in user's own row.
// Guests keep these on the device only (the store saves them).
import { normalizePins, normalizeRecent } from "../../analysis/homePrefs";
import { useFlow } from "../../store/useFlow";
import { getSupabase } from "./client";

/** The SQL that creates the table (also in supabase/schema.sql). */
export const homePrefsTableSql = `create table if not exists public.home_prefs (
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
notify pgrst, 'reload schema';`;

type Row = {
  pins: unknown;
  recent: unknown;
  for_you_hidden: boolean | null;
};

/** True while applying the account's values, so they aren't saved straight back. */
let applying = false;
/** The account whose values are loaded; saves wait until it's set. */
let loadedFor: string | null = null;

const snapshot = () => {
  const s = useFlow.getState();
  return {
    pins: s.homePins,
    recent: s.recentViews,
    for_you_hidden: s.forYouHidden,
  };
};

/**
 * On sign-in: the account's saved values replace the device's. An account
 * with nothing saved yet takes the device's. Signing out keeps the device
 * copy. A missing table (SQL not run yet) leaves everything on the device.
 */
export async function syncHomePrefsFor(userId: string | null) {
  loadedFor = null;
  const supabase = getSupabase();
  if (!userId || !supabase) return;
  try {
    const { data, error } = await supabase
      .from("home_prefs")
      .select("pins, recent, for_you_hidden")
      .maybeSingle();
    if (error) throw error;
    if (useFlow.getState().cloudUser?.id !== userId) return;
    if (data) {
      const row = data as Row;
      applying = true;
      useFlow.setState({
        homePins: normalizePins(row.pins),
        recentViews: normalizeRecent(row.recent),
        forYouHidden: row.for_you_hidden === true,
      });
      applying = false;
      loadedFor = userId;
    } else {
      loadedFor = userId;
      await saveHomePrefs();
    }
  } catch (e) {
    applying = false;
    // Kept on the device; the next sign-in tries again.
    console.warn(
      "Home preferences not synced:",
      (e as { message?: string })?.message ?? String(e),
    );
  }
}

/**
 * Switching from one account to another: empty the pins, recently viewed and
 * the hide setting first (without saving that to either account), so one
 * account's Home never shows in another. The next account's row then loads.
 */
export function clearForAccountSwitch() {
  loadedFor = null;
  applying = true;
  useFlow.setState({ homePins: [], recentViews: [], forYouHidden: false });
  applying = false;
}

/** Saves the current values to the account (signed in only). */
export async function saveHomePrefs() {
  const supabase = getSupabase();
  const user = useFlow.getState().cloudUser;
  if (!supabase || !user || loadedFor !== user.id) return;
  const { error } = await supabase.from("home_prefs").upsert({
    user_id: user.id,
    ...snapshot(),
    updated_at: new Date().toISOString(),
  });
  if (error) console.warn("Home preferences not saved:", error.message);
}

/**
 * Saves to the account whenever pins, recently viewed or the hide setting
 * change (a short wait groups quick changes). Returns the unsubscribe.
 */
export function watchHomePrefs() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = useFlow.subscribe((s, before) => {
    if (applying) return;
    if (
      s.homePins === before.homePins &&
      s.recentViews === before.recentViews &&
      s.forYouHidden === before.forYouHidden
    )
      return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void saveHomePrefs(), 600);
  });
  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}
