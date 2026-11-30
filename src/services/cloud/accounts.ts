// Account rules and wording for optional sign-in (Menu → Saved versions).
// Pure: no Supabase, no React, so tests can check every rule.
import { detectPlatform, type InstallEnv } from "../installPlatform";

export const usernamePattern = /^[a-z0-9_]{3,20}$/;
export const minPasswordLength = 8;

/** Usernames are stored lowercase; "Chloe_Li" and "chloe_li" are the same. */
export function normalizeUsername(name: string) {
  return name.trim().toLowerCase();
}

/** Why a username can't be used, or null when its format is fine. */
export function usernameProblem(name: string): string | null {
  const n = normalizeUsername(name);
  if (n.length < 3) return "Use at least 3 characters.";
  if (n.length > 20) return "Use 20 characters or fewer.";
  if (!usernamePattern.test(n))
    return "Use only letters, numbers and underscores (_).";
  return null;
}

export function isEmail(text: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
}

/** What the "Username or email" field holds. */
export function identifierKind(text: string): "email" | "username" | "invalid" {
  const t = text.trim();
  if (t.includes("@")) return isEmail(t) ? "email" : "invalid";
  return usernameProblem(t) ? "invalid" : "username";
}

export function passwordProblem(password: string): string | null {
  return password.length < minPasswordLength
    ? `Use at least ${minPasswordLength} characters.`
    : null;
}

/**
 * A simple strength hint: length plus a mix of lowercase, uppercase,
 * numbers and symbols. Advice only; the rule is 8 characters or more.
 */
export function passwordStrength(password: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
} {
  if (!password) return { level: 0, label: "" };
  if (password.length < minPasswordLength)
    return { level: 0, label: "Too short" };
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) =>
    r.test(password),
  ).length;
  const score =
    kinds + (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0);
  if (score >= 4) return { level: 3, label: "Strong" };
  if (score >= 3) return { level: 2, label: "Good" };
  return { level: 1, label: "Weak: add length, numbers or symbols" };
}

/** Wording shared by the sign-in screens and tests. */
export const accountText = {
  wrongPassword: "Wrong username/email or password.",
  linkSent:
    "If an account exists, we sent a link. Open the link on this device.",
  resetSent:
    "If an account exists, we sent an email with a link to set a new password.",
  linkNote: "Open the link on this device.",
  browserSignedIn:
    "You’re signed in here. To use the installed app, sign in there with your password or a new link.",
  unconfirmed:
    "Confirm your email first: open the link we sent when you created the account.",
  usernameTaken: "That username is taken. Try another.",
  usernameFunctionMissing:
    "Signing in with a username isn’t set up yet. Use your email instead.",
  offline:
    "Couldn’t reach the sign-in service. Check your connection and try again.",
  tooMany: "Too many tries. Wait a few minutes and try again.",
};

/**
 * True when a sign-in link was opened in a phone's browser instead of the
 * installed app: the person is signed in here, but not in the app.
 */
export function signedInOutsideApp(env: InstallEnv, fromLink: boolean) {
  if (!fromLink) return false;
  const p = detectPlatform(env);
  return ["ios", "ipados", "android"].includes(p.os) && !p.installed;
}

/** Reads a sign-in link's details from a URL (hash or query). */
export function linkDetails(url: string) {
  const hash = url.includes("#") ? url.split("#")[1] : "";
  const query = url.includes("?") ? url.split("?")[1].split("#")[0] : "";
  const params = new URLSearchParams(hash || query);
  const extra = new URLSearchParams(query);
  return {
    hasTokens: params.has("access_token") || extra.has("code"),
    recovery: params.get("type") === "recovery",
  };
}

type NamedUser = {
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
} | null;

/** Home's greeting: "Hi, Chloé", "Hi, chloe_li", or the guest welcome. */
export function greetingFor(user: NamedUser) {
  if (!user) return "Welcome to Norman Flow";
  const first = user.firstName?.trim();
  if (first) return `Hi, ${first}`;
  if (user.username) return `Hi, ${user.username}`;
  return "Welcome back";
}

/** The account button's letters: first and last initials, or the username's first letter. */
export function initialsFor(user: NamedUser) {
  if (!user) return "";
  const letter = (s?: string | null) =>
    (s?.trim()?.[0] ?? "").toLocaleUpperCase("en-US");
  const fromName = letter(user.firstName) + letter(user.lastName);
  if (fromName) return fromName;
  return letter(user.username);
}
