// Each saved account's session on this browser, under its own key, so the
// app can switch between accounts without a password. Only Supabase's tokens
// are kept, never a password. (Phones use sessionVault.ts: secure storage.)

export type SavedSession = { access_token: string; refresh_token: string };

const key = (userId: string) => `nf-account-session:${userId}`;
const storage = () =>
  typeof window !== "undefined" ? window.localStorage : undefined;

export async function saveSession(userId: string, session: SavedSession) {
  storage()?.setItem(key(userId), JSON.stringify(session));
}

export async function loadSession(userId: string): Promise<SavedSession | null> {
  return parseSession(storage()?.getItem(key(userId)) ?? null);
}

export async function removeSession(userId: string) {
  storage()?.removeItem(key(userId));
}

export function parseSession(raw: string | null): SavedSession | null {
  try {
    const s = raw ? (JSON.parse(raw) as Partial<SavedSession>) : null;
    return s?.access_token && s.refresh_token
      ? { access_token: s.access_token, refresh_token: s.refresh_token }
      : null;
  } catch {
    return null;
  }
}
