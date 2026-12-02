// Sign-in is email or username with a password (or a one-time email link),
// through Supabase Auth only: there is deliberately no Google, Apple or other
// social sign-in. Passwords pass straight to Supabase Auth and are never
// stored by the app (state, device storage or Supabase tables).
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { cleanWatchLine, defaultWatchLine } from "../../config/watchLine";
import { isPersonalUpload, useFlow } from "../../store/useFlow";
import { cleanVersionName, newVersionId } from "../savedVersions";
import type { InstallEnv } from "../installPlatform";
import {
  accountText,
  identifierKind,
  isEmail,
  linkDetails,
  normalizeUsername,
  passwordProblem,
  signedInOutsideApp,
  usernameProblem,
} from "./accounts";
import { authRedirectUrl, getSupabase } from "./client";
import { applyAccountPrefs } from "./prefs";
import { clearForAccountSwitch } from "./homePrefs";
import {
  displayNameFor,
  maskEmail,
  nextAccount,
  rememberAccount,
} from "./recentAccounts";
import { loadSession, removeSession, saveSession } from "./sessionVault";
import { requireOnline } from "../network";
import { cloudConfig, cloudConfigured } from "./config";
import { siteUrl } from "../../config/cityLinks";
import {
  addCloudVersion,
  cloudReachable,
  deleteCloudAccount,
  deleteCloudVersion,
  listCloudVersions,
  renameCloudVersion,
  tokensFromUrl,
} from "./sync";

let started = false;

/** Reads the browser's environment for the "opened in the browser" check. */
function webEnv(): InstallEnv | null {
  if (
    typeof navigator === "undefined" ||
    typeof window === "undefined" ||
    typeof document === "undefined"
  )
    return null;
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    navigatorStandalone: (navigator as { standalone?: boolean }).standalone,
    displayModeInstalled: [
      "standalone",
      "fullscreen",
      "minimal-ui",
      "window-controls-overlay",
    ].some((m) => window.matchMedia?.(`(display-mode: ${m})`).matches),
    referrer: document.referrer,
  };
}

/**
 * Starts optional sign-in, once, from the root layout. Does nothing without
 * Supabase settings; if the project doesn't answer, sign-in stays hidden and
 * the app keeps working on this device only. Sessions are kept on the device
 * until the person signs out.
 */
export async function startCloud() {
  if (started || !cloudConfigured) return;
  started = true;
  // Read before the client takes the tokens out of the page address.
  const link =
    Platform.OS === "web" && typeof window !== "undefined"
      ? linkDetails(window.location.href)
      : { hasTokens: false, recovery: false };
  if (!(await cloudReachable(cloudConfig.url, cloudConfig.key))) return;
  const client = getSupabase();
  if (!client) return;
  useFlow.setState({ cloudAvailable: true });

  client.auth.onAuthStateChange((event, session) => {
    // The website's reset page asks for the new password itself.
    if (event === "PASSWORD_RECOVERY" && !onResetPage())
      useFlow.setState({ cloudNotice: "recovery" });
    const user = session?.user;
    // Keep this account's latest session on the device (refreshed tokens
    // too), so Switch account can come back to it without a password.
    // Outside the callback: Supabase calls made inside it can stall.
    if (user && session && !onResetPage())
      setTimeout(() => void rememberSession(user.id, user.email ?? "", session), 0);
    const current = useFlow.getState().cloudUser;
    if (user?.id === current?.id) return;
    if (user) {
      // From one account straight to another: nothing of the first may
      // show in the second (pins, recently viewed, cached versions, inbox).
      if (current) {
        clearForAccountSwitch();
        useFlow.setState({ cloudVersions: [], inboxUnread: 0 });
      }
      useFlow.setState({
        cloudUser: { id: user.id, email: user.email ?? "" },
      });
      // The account's map choices (ward names, ward colors) follow the user.
      applyAccountPrefs(user.user_metadata);
      // A sign-in link opened in a phone's browser, not the installed app.
      const env = webEnv();
      if (
        event === "SIGNED_IN" &&
        !link.recovery &&
        env &&
        signedInOutsideApp(env, link.hasTokens)
      )
        useFlow.setState({ cloudNotice: "browser" });
      // Outside the auth callback: Supabase calls made inside it can stall.
      setTimeout(() => {
        void loadProfile();
        void refreshCloudVersions();
      }, 0);
    } else {
      // Signed out: forget the account's cached versions on this device.
      useFlow.setState({ cloudUser: null, cloudVersions: [] });
    }
  });

  // Phones: sign-in and reset links come back as deep links (normanflow://menu#…).
  if (Platform.OS !== "web") {
    const handle = async (url: string | null) => {
      const tokens = url ? tokensFromUrl(url) : undefined;
      if (!url || !tokens) return;
      await client.auth.setSession(tokens);
      if (linkDetails(url).recovery)
        useFlow.setState({ cloudNotice: "recovery" });
    };
    void handle(await Linking.getInitialURL());
    Linking.addEventListener("url", ({ url }) => void handle(url));
  }
}

function requireSupabase() {
  requireOnline();
  const client = getSupabase();
  if (!client) throw new Error("Sign-in isn’t available right now.");
  return client;
}

type AuthFailure = {
  message?: string;
  status?: number;
  name?: string;
  code?: string;
};
const isOffline = (e: AuthFailure | null | undefined) =>
  Boolean(e && (e.name === "AuthRetryableFetchError" || e.status === 0));
const isRateLimited = (e: AuthFailure | null | undefined) =>
  Boolean(e && (e.status === 429 || /rate limit/i.test(e.message ?? "")));

/** Calls the server function that handles usernames (see supabase/functions). */
async function usernameAction(body: Record<string, string>) {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke("account-auth", {
    body,
  });
  if (!error) return data as Record<string, string>;
  const response = (error as { context?: Response }).context;
  if (response && typeof response.status === "number") {
    if (response.status === 404)
      throw new Error(accountText.usernameFunctionMissing);
    if (response.status === 429) throw new Error(accountText.tooMany);
    const answer = await response.json().catch(() => ({}));
    if (answer?.error === "unconfirmed")
      throw new Error(accountText.unconfirmed);
    if (answer?.error === "invalid") throw new Error(accountText.wrongPassword);
  }
  throw new Error(accountText.offline);
}

/** True on the website's /reset-password page. */
const onResetPage = () =>
  Platform.OS === "web" &&
  typeof window !== "undefined" &&
  window.location.pathname.startsWith("/reset-password");

/** The website page that password reset emails open (never an app link). */
export const resetPasswordUrl = `${siteUrl}/reset-password`;

/**
 * Saves the account to Recent accounts and its session to the vault. Never
 * a password or the full email. Drops the oldest beyond 5 (and its session).
 */
async function rememberSession(
  userId: string,
  email: string,
  session: { access_token: string; refresh_token: string },
) {
  await saveSession(userId, {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  const before = useFlow.getState().recentAccounts.find((a) => a.id === userId);
  const user = useFlow.getState().cloudUser;
  const profile = user?.id === userId ? user : undefined;
  const { list, dropped } = rememberAccount(useFlow.getState().recentAccounts, {
    id: userId,
    displayName: profile
      ? displayNameFor({ ...profile, email })
      : (before?.displayName ?? displayNameFor({ email })),
    username: profile?.username ?? before?.username ?? null,
    maskedEmail: maskEmail(email) || before?.maskedEmail || "",
    hasSession: true,
  });
  useFlow.setState({ recentAccounts: list });
  for (const a of dropped) await removeSession(a.id);
}

/** Updates the current account's name and username in Recent accounts. */
function updateRecentProfile() {
  const user = useFlow.getState().cloudUser;
  if (!user) return;
  useFlow.setState((s) => ({
    recentAccounts: s.recentAccounts.map((a) =>
      a.id === user.id
        ? {
            ...a,
            displayName: displayNameFor(user),
            username: user.username ?? a.username,
            maskedEmail: maskEmail(user.email) || a.maskedEmail,
          }
        : a,
    ),
  }));
}

/** Marks a saved account as needing its password (its session is gone). */
function forgetSession(userId: string) {
  useFlow.setState((s) => ({
    recentAccounts: s.recentAccounts.map((a) =>
      a.id === userId ? { ...a, hasSession: false } : a,
    ),
  }));
}

/**
 * Switches to a saved account. "switched" when its session on this device
 * still works; "password" when it has none or it expired (sign in again).
 * The current account stays saved.
 */
export async function switchAccount(userId: string): Promise<"switched" | "password"> {
  const client = requireSupabase();
  if (useFlow.getState().cloudUser?.id === userId) return "switched";
  const saved = await loadSession(userId);
  if (!saved) {
    forgetSession(userId);
    return "password";
  }
  const { data, error } = await client.auth.setSession(saved);
  if (error || data.user?.id !== userId) {
    await removeSession(userId);
    forgetSession(userId);
    return "password";
  }
  // The auth listener switches the user; load this account's own things.
  await loadProfile();
  void refreshCloudVersions();
  return "switched";
}

/**
 * Removes an account from this device: signs it out here and deletes its
 * saved session. If it's the current one, moves on like Sign out.
 */
export async function removeAccount(userId: string) {
  const current = useFlow.getState().cloudUser;
  if (current?.id === userId) await signOut();
  else {
    const saved = await loadSession(userId);
    // Best effort: end that session on the server too.
    if (saved && cloudConfigured)
      await fetch(`${cloudConfig.url}/auth/v1/logout?scope=local`, {
        method: "POST",
        headers: {
          apikey: cloudConfig.key,
          Authorization: `Bearer ${saved.access_token}`,
        },
      }).catch(() => {});
    await removeSession(userId);
  }
  useFlow.setState((s) => ({
    recentAccounts: s.recentAccounts.filter((a) => a.id !== userId),
  }));
}

/** Loads the signed-in account's username (null if it has none yet). */
export async function loadProfile() {
  const client = getSupabase();
  const user = useFlow.getState().cloudUser;
  if (!client || !user) return;
  // Each step needs a later SQL update (names: November 30; role and the
  // admin watch line: supabase/migrations/20261201_admin_feedback.sql).
  // Before those run, read what's there.
  type Row = {
    username?: string;
    first_name?: string | null;
    last_name?: string | null;
    role?: string | null;
    watch_line?: number | string | null;
  } | null;
  const read = async (columns: string) => {
    const res = await client
      .from("profiles")
      .select(columns)
      .eq("user_id", user.id)
      .maybeSingle();
    return { data: res.data as unknown as Row, error: res.error };
  };
  let { data, error } = await read(
    "username, first_name, last_name, role, watch_line",
  );
  if (error) ({ data, error } = await read("username, first_name, last_name"));
  if (error) ({ data, error } = await read("username"));
  if (error) return; // Leave it unknown; the rest of the account still works.
  const row = data;
  const current = useFlow.getState().cloudUser;
  const role = row?.role === "admin" ? "admin" : "user";
  if (current?.id === user.id)
    useFlow.setState({
      cloudUser: {
        ...current,
        username: row?.username ?? null,
        firstName: row?.first_name ?? null,
        lastName: row?.last_name ?? null,
        role,
        // Only admins have one; the database refuses it for everyone else.
        watchLine:
          role === "admin" ? cleanWatchLine(Number(row?.watch_line)) : null,
      },
    });
  updateRecentProfile();
}

/**
 * A City admin's own watch line (null puts back 0.80). It only changes that
 * admin's view; the database refuses it for anyone who isn't an admin.
 * Updates the screen right away and puts it back if saving fails.
 */
export async function saveAdminWatchLine(line: number | null) {
  const client = getSupabase();
  const before = useFlow.getState().cloudUser;
  requireOnline();
  if (!client || !before || before.role !== "admin")
    throw new Error("Only City admins can change the watch line.");
  const value = line === null || line === defaultWatchLine ? null : line;
  useFlow.setState({ cloudUser: { ...before, watchLine: value } });
  const { error } = await client
    .from("profiles")
    .update({ watch_line: value })
    .eq("user_id", before.id);
  if (error) {
    const now = useFlow.getState().cloudUser;
    if (now?.id === before.id)
      useFlow.setState({ cloudUser: { ...now, watchLine: before.watchLine } });
    throw new Error("Couldn’t save the watch line. Please try again.");
  }
}

/** The SQL that adds the name columns (also in supabase/schema.sql). */
export const nameColumnsSql = `alter table public.profiles
  add column if not exists first_name text
    check (first_name is null or char_length(first_name) <= 40);
alter table public.profiles
  add column if not exists last_name text
    check (last_name is null or char_length(last_name) <= 40);
notify pgrst, 'reload schema';`;

export const nameColumnsMissing =
  "Names can’t be saved yet: the database is missing the first_name and last_name columns. Run the “First and last name” SQL from supabase/schema.sql in the Supabase SQL Editor.";

type DbError = { code?: string; message?: string } | null;
/** A missing column: Postgres (42703) or PostgREST's schema cache (PGRST204). */
const missingNameColumns = (e: DbError) =>
  Boolean(
    e &&
    (e.code === "42703" ||
      e.code === "PGRST204" ||
      /(first|last)_name/.test(e.message ?? "")),
  );
/** The real error, in words a person can act on. */
function profileError(e: NonNullable<DbError>) {
  if (missingNameColumns(e)) return new Error(nameColumnsMissing);
  if (e.code === "23505") return new Error(accountText.usernameTaken);
  if (isOffline(e as AuthFailure) || /fetch|network/i.test(e.message ?? ""))
    return new Error(accountText.offline);
  return new Error(
    e.message || `Couldn’t save (error ${e.code ?? "unknown"}).`,
  );
}

/** Reads the profile row again from Supabase, so a save is confirmed. */
async function readProfile(userId: string, withNames: boolean) {
  const { data, error } = await requireSupabase()
    .from("profiles")
    .select(withNames ? "username, first_name, last_name" : "username")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw profileError(error);
  return data as unknown as {
    username?: string | null;
    first_name?: string | null;
    last_name?: string | null;
  } | null;
}

/**
 * Saves the optional first and last name (blank clears them), then reads
 * them back from Supabase and puts the confirmed values in the store, so
 * Home's greeting updates right away. Throws the real error.
 */
export async function saveProfileNames(firstName: string, lastName: string) {
  const client = requireSupabase();
  const user = useFlow.getState().cloudUser;
  if (!user) throw new Error("Sign in first.");
  const clean = (s: string) =>
    s.trim().replace(/\s+/g, " ").slice(0, 40) || null;
  const first_name = clean(firstName),
    last_name = clean(lastName);
  const { data, error } = await client
    .from("profiles")
    .update({ first_name, last_name })
    .eq("user_id", user.id)
    .select("user_id");
  if (error) throw profileError(error);
  // No row changed: the account has no profile yet (row-level security
  // returns no error for that).
  if (!data || (data as unknown[]).length === 0)
    throw new Error("Your account has no profile yet. Save a username first.");
  const row = await readProfile(user.id, true);
  const saved = {
    firstName: row?.first_name ?? null,
    lastName: row?.last_name ?? null,
  };
  if (saved.firstName !== first_name || saved.lastName !== last_name)
    throw new Error("The name didn’t save. Try again.");
  const current = useFlow.getState().cloudUser;
  if (current?.id === user.id)
    useFlow.setState({ cloudUser: { ...current, ...saved } });
  return saved;
}

/**
 * Changes the username; the database refuses one that's taken (any case).
 * Reads it back from Supabase afterwards so the save is confirmed.
 */
export async function changeUsername(name: string) {
  const problem = usernameProblem(name);
  if (problem) throw new Error(problem);
  const client = requireSupabase();
  const user = useFlow.getState().cloudUser;
  if (!user) throw new Error("Sign in first.");
  const username = normalizeUsername(name);
  if (username === user.username) return username;
  const { error } = user.username
    ? await client.from("profiles").update({ username }).eq("user_id", user.id)
    : await client.from("profiles").insert({ user_id: user.id, username });
  if (error) throw profileError(error);
  const row = await readProfile(user.id, false);
  if (row?.username !== username)
    throw new Error("The username didn’t save. Try again.");
  const current = useFlow.getState().cloudUser;
  if (current?.id === user.id)
    useFlow.setState({ cloudUser: { ...current, username } });
  return username;
}

/** "available", "taken" or "invalid" for a username; "unknown" if offline. */
export async function checkUsername(
  name: string,
): Promise<"available" | "taken" | "invalid" | "unknown"> {
  if (usernameProblem(name)) return "invalid";
  const client = getSupabase();
  if (!client) return "unknown";
  const { data, error } = await client.rpc("username_available", {
    wanted: normalizeUsername(name),
  });
  if (error) return "unknown";
  return data ? "available" : "taken";
}

/**
 * Creates an account (email + password, with the username in the sign-up
 * details; the database turns it into the profile row). Returns whether the
 * person is signed in now, or must confirm their email first.
 */
export async function createAccount(input: {
  username: string;
  email: string;
  password: string;
}) {
  const problem =
    usernameProblem(input.username) ??
    (isEmail(input.email) ? null : "Enter a valid email address.") ??
    passwordProblem(input.password);
  if (problem) throw new Error(problem);
  if ((await checkUsername(input.username)) === "taken")
    throw new Error(accountText.usernameTaken);
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      emailRedirectTo: authRedirectUrl(),
      data: { username: normalizeUsername(input.username) },
    },
  });
  if (error) {
    if (isOffline(error)) throw new Error(accountText.offline);
    if (isRateLimited(error)) throw new Error(accountText.tooMany);
    if (/database error/i.test(error.message))
      throw new Error(accountText.usernameTaken);
    if (/password/i.test(error.message)) throw new Error(error.message);
    throw new Error(
      "Couldn’t create the account. If you already have one, sign in or use Forgot password.",
    );
  }
  return { signedIn: Boolean(data.session) };
}

/** Signs in with a username or email and a password. */
export async function signInWithPassword(identifier: string, password: string) {
  const kind = identifierKind(identifier);
  if (kind === "invalid" || !password)
    throw new Error(accountText.wrongPassword);
  const client = requireSupabase();
  if (kind === "username") {
    const tokens = await usernameAction({
      action: "password",
      identifier: normalizeUsername(identifier),
      password,
    });
    const { error } = await client.auth.setSession({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
    });
    if (error) throw new Error(accountText.offline);
    return;
  }
  const { error } = await client.auth.signInWithPassword({
    email: identifier.trim(),
    password,
  });
  if (!error) return;
  if (isOffline(error)) throw new Error(accountText.offline);
  if (isRateLimited(error)) throw new Error(accountText.tooMany);
  if (/not confirmed/i.test(error.message))
    throw new Error(accountText.unconfirmed);
  throw new Error(accountText.wrongPassword);
}

/**
 * Emails a one-time sign-in link to the account's address. Never creates an
 * account, and answers the same whether or not the account exists.
 */
export async function sendSignInLink(identifier: string) {
  const kind = identifierKind(identifier);
  if (kind === "invalid") return; // Same answer: nothing to send.
  if (kind === "username") {
    await usernameAction({
      action: "link",
      identifier: normalizeUsername(identifier),
      redirectTo: authRedirectUrl(),
    });
    return;
  }
  const { error } = await requireSupabase().auth.signInWithOtp({
    email: identifier.trim(),
    options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: false },
  });
  if (isOffline(error)) throw new Error(accountText.offline);
  if (isRateLimited(error)) throw new Error(accountText.tooMany);
  // Any other error (such as "no such account") gets the same answer.
}

/** Emails a link to set a new password; the same answer either way. */
export async function sendPasswordReset(identifier: string) {
  const kind = identifierKind(identifier);
  if (kind === "invalid") return;
  if (kind === "username") {
    await usernameAction({
      action: "reset",
      identifier: normalizeUsername(identifier),
      redirectTo: resetPasswordUrl,
    });
    return;
  }
  // Always the website's reset page, even from the installed app or a
  // phone build: it works on any device.
  const { error } = await requireSupabase().auth.resetPasswordForEmail(
    identifier.trim(),
    { redirectTo: resetPasswordUrl },
  );
  if (isOffline(error)) throw new Error(accountText.offline);
  if (isRateLimited(error)) throw new Error(accountText.tooMany);
}

/** Sets a new password for the signed-in account (reset, change or add). */
export async function setPassword(password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const { error } = await requireSupabase().auth.updateUser({ password });
  if (!error) return;
  if (isOffline(error)) throw new Error(accountText.offline);
  if (/different from the old/i.test(error.message))
    throw new Error("Choose a password you haven’t used for this account.");
  throw new Error(error.message);
}

export const currentPasswordWrong = "Current password is incorrect";

/**
 * Change password: checks the current password first by signing in again
 * with it (same account, so the person stays signed in), then sets the new
 * one. A wrong current password changes nothing.
 */
export async function changePassword(current: string, next: string) {
  const client = requireSupabase();
  const user = useFlow.getState().cloudUser;
  if (!user?.email) throw new Error("Sign in first.");
  if (!current) throw new Error("Enter your current password.");
  const problem = passwordProblem(next);
  if (problem) throw new Error(problem);
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: current,
  });
  if (error) {
    if (isOffline(error)) throw new Error(accountText.offline);
    if (isRateLimited(error)) throw new Error(accountText.tooMany);
    throw new Error(currentPasswordWrong);
  }
  await setPassword(next);
}

/**
 * Changes the account's email. Supabase emails a confirmation link (to the
 * new address, and to the old one when "Secure email change" is on); the
 * email changes once it's confirmed.
 */
export async function changeEmail(email: string) {
  requireOnline();
  const next = email.trim();
  if (!isEmail(next)) throw new Error("Enter a valid email address.");
  const user = useFlow.getState().cloudUser;
  if (!user) throw new Error("Sign in first.");
  if (next.toLowerCase() === user.email.toLowerCase())
    throw new Error("That’s already your email.");
  const { error } = await requireSupabase().auth.updateUser(
    { email: next },
    { emailRedirectTo: authRedirectUrl() },
  );
  if (!error) return;
  if (isOffline(error)) throw new Error(accountText.offline);
  if (isRateLimited(error)) throw new Error(accountText.tooMany);
  if (/already|registered|exists/i.test(error.message))
    throw new Error("Another account already uses that email.");
  throw new Error(error.message);
}

/** Saves a username for an account that doesn't have one yet. */
export async function claimUsername(name: string) {
  const problem = usernameProblem(name);
  if (problem) throw new Error(problem);
  const client = requireSupabase();
  const user = useFlow.getState().cloudUser;
  if (!user) throw new Error("Sign in first.");
  const username = normalizeUsername(name);
  const { error } = await client
    .from("profiles")
    .insert({ user_id: user.id, username });
  if (error) {
    if (error.code === "23505") throw new Error(accountText.usernameTaken);
    throw new Error(accountText.offline);
  }
  useFlow.setState({ cloudUser: { ...user, username } });
}

/**
 * Signs out the current account only (here), then switches to the next saved
 * account that still has a session, or to guest. The account stays in
 * Recent accounts, needing its password next time.
 */
export async function signOut() {
  const client = getSupabase();
  const current = useFlow.getState().cloudUser;
  await client?.auth.signOut({ scope: "local" }).catch(() => {});
  if (current) {
    await removeSession(current.id);
    forgetSession(current.id);
  }
  useFlow.setState({ cloudUser: null, cloudVersions: [], cloudNotice: null });
  const next = current
    ? nextAccount(useFlow.getState().recentAccounts, current.id)
    : null;
  if (next && client) {
    // Its session may have expired: then stay a guest (it asks for the
    // password next time).
    await switchAccount(next.id).catch(() => "password");
  }
}

/**
 * The website's reset page: saves the new password for the account the
 * reset link signed in, then signs that account out everywhere (other
 * devices too, and its saved session here), so it signs in again with the
 * new password.
 */
export async function finishPasswordReset(password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const client = requireSupabase();
  const { data: before } = await client.auth.getUser();
  const { error } = await client.auth.updateUser({ password });
  if (error) {
    if (isOffline(error)) throw new Error(accountText.offline);
    throw new Error(
      /same|different/i.test(error.message)
        ? "Choose a password you haven’t used for this account."
        : "Your password couldn’t be changed. Send a new link and try again.",
    );
  }
  const userId = before.user?.id;
  await client.auth.signOut({ scope: "global" }).catch(() => {});
  if (userId) {
    await removeSession(userId);
    forgetSession(userId);
  }
  useFlow.setState({ cloudUser: null, cloudVersions: [], cloudNotice: null });
}

export async function refreshCloudVersions() {
  const client = getSupabase();
  if (!client || !useFlow.getState().cloudUser) return;
  useFlow.setState({ cloudVersions: await listCloudVersions(client) });
}

function requireClient() {
  requireOnline();
  const client = getSupabase();
  if (!client || !useFlow.getState().cloudUser)
    throw new Error("Sign in to use account versions.");
  return client;
}

/** Saves the current rankings to the account under a name. */
export async function saveToCloud(name: string) {
  const client = requireClient();
  const state = useFlow.getState();
  const saved = await addCloudVersion(client, {
    id: newVersionId(),
    name: cleanVersionName(name) || "Saved version",
    savedAt: new Date().toISOString(),
    uploads: state.files.filter(isPersonalUpload),
    settings: state.settings,
  });
  useFlow.setState((s) => ({
    cloudVersions: [saved, ...s.cloudVersions],
    activeVersionId: saved.id,
  }));
  return saved;
}

export async function renameInCloud(id: string, name: string) {
  await renameCloudVersion(requireClient(), id, name);
  useFlow.setState((s) => ({
    cloudVersions: s.cloudVersions.map((v) =>
      v.id === id ? { ...v, name: cleanVersionName(name) } : v,
    ),
  }));
}

export async function deleteFromCloud(id: string) {
  await deleteCloudVersion(requireClient(), id);
  useFlow.setState((s) => ({
    cloudVersions: s.cloudVersions.filter((v) => v.id !== id),
    activeVersionId: s.activeVersionId === id ? null : s.activeVersionId,
  }));
}

/** Copies this device's saved versions into the account (first sign-in). */
export async function copyDeviceVersionsToCloud() {
  const client = requireClient();
  const local = useFlow.getState().savedVersions;
  for (const version of [...local].reverse())
    await addCloudVersion(client, version);
  await refreshCloudVersions();
}

/** Marks this account as asked, whether they chose Copy or Not now. */
export function markCopyAsked() {
  const user = useFlow.getState().cloudUser;
  if (user)
    useFlow.setState((s) => ({
      cloudCopyAsked: { ...s.cloudCopyAsked, [user.id]: true },
    }));
}

/** Deletes the account and its saved versions, then signs out. */
export async function deleteAccount() {
  const client = requireClient();
  const cloudIds = new Set(useFlow.getState().cloudVersions.map((v) => v.id));
  const deleted = useFlow.getState().cloudUser?.id;
  await deleteCloudAccount(client);
  await client.auth.signOut({ scope: "local" }).catch(() => {});
  if (deleted) {
    await removeSession(deleted);
    useFlow.setState((s) => ({
      recentAccounts: s.recentAccounts.filter((a) => a.id !== deleted),
    }));
  }
  useFlow.setState((s) => ({
    cloudUser: null,
    cloudVersions: [],
    activeVersionId:
      s.activeVersionId && cloudIds.has(s.activeVersionId)
        ? null
        : s.activeVersionId,
  }));
}
