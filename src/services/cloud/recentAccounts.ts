// "Recent accounts" on this device: who has signed in here, for "Sign in
// as…" and Switch account. Never a password or a full email: a display
// name, the username, a masked email and a color. Pure (no imports), so the
// store can use it while loading.

export type RecentAccount = {
  id: string;
  /** First and last name, else the username, else the masked email. */
  displayName: string;
  username: string | null;
  /** "x•••@gmail.com" */
  maskedEmail: string;
  /** The initial's circle color. */
  color: string;
  /** A saved session on this device: switches in without a password. */
  hasSession: boolean;
  /** When it was last used here (newest first). */
  lastUsed: number;
};

/** At most 5 accounts per device. */
export const maxRecentAccounts = 5;

/** "pat@example.com" → "p•••@example.com" */
export function maskEmail(email: string) {
  const [name, domain] = email.trim().split("@");
  if (!name || !domain) return "";
  return `${name[0]}•••@${domain}`;
}

const palette = ["#3B5BA9", "#2E7D4F", "#8E3B8E", "#B5541E", "#1F7A8C", "#6B4FA0"];
/** A steady color for an account, from its id. */
export function accountColor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}

export function displayNameFor(u: {
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  email?: string;
}) {
  const full = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
  return full || u.username || maskEmail(u.email ?? "") || "Account";
}

/** "J" for the circle. */
export const initialOf = (a: Pick<RecentAccount, "displayName">) =>
  (a.displayName.trim()[0] ?? "?").toUpperCase();

/**
 * Adds or updates an account (newest first). When there are already 5, the
 * one used least recently drops off. Returns the list and any account that
 * dropped off (so its saved session can be deleted too).
 */
export function rememberAccount(
  list: RecentAccount[],
  entry: Omit<RecentAccount, "color" | "lastUsed"> & { lastUsed?: number },
): { list: RecentAccount[]; dropped: RecentAccount[] } {
  const others = list.filter((a) => a.id !== entry.id);
  const before = list.find((a) => a.id === entry.id);
  const next: RecentAccount = {
    ...entry,
    color: before?.color ?? accountColor(entry.id),
    lastUsed: entry.lastUsed ?? Date.now(),
  };
  const all = [next, ...others].sort((a, b) => b.lastUsed - a.lastUsed);
  return {
    list: all.slice(0, maxRecentAccounts),
    dropped: all.slice(maxRecentAccounts),
  };
}

/** The saved list, cleaned (bad entries dropped, 5 at most). */
export function normalizeRecentAccounts(saved: unknown): RecentAccount[] {
  return Array.isArray(saved)
    ? (saved as RecentAccount[])
        .filter(
          (a) =>
            a &&
            typeof a.id === "string" &&
            typeof a.displayName === "string" &&
            typeof a.maskedEmail === "string",
        )
        .map((a) => ({
          ...a,
          username: typeof a.username === "string" ? a.username : null,
          color: typeof a.color === "string" ? a.color : accountColor(a.id),
          hasSession: a.hasSession === true,
          lastUsed: typeof a.lastUsed === "number" ? a.lastUsed : 0,
        }))
        .sort((a, b) => b.lastUsed - a.lastUsed)
        .slice(0, maxRecentAccounts)
    : [];
}

/** The next account to switch to after signing out of `currentId`. */
export function nextAccount(list: RecentAccount[], currentId: string) {
  return list.find((a) => a.id !== currentId && a.hasSession) ?? null;
}
