// Each saved account's session on this device, stored separately so the app
// can switch between accounts without a password. Phones: the system's
// secure storage (expo-secure-store). Only Supabase's tokens are kept, never
// a password. The website uses sessionVault.web.ts.
import * as SecureStore from "expo-secure-store";

export type SavedSession = { access_token: string; refresh_token: string };

// Keys may only use letters, numbers, ".", "-" and "_".
const key = (userId: string) => `nf_session_${userId.replace(/[^\w.-]/g, "")}`;

export async function saveSession(userId: string, session: SavedSession) {
  await SecureStore.setItemAsync(key(userId), JSON.stringify(session));
}

export async function loadSession(userId: string): Promise<SavedSession | null> {
  const raw = await SecureStore.getItemAsync(key(userId)).catch(() => null);
  return parseSession(raw);
}

export async function removeSession(userId: string) {
  await SecureStore.deleteItemAsync(key(userId)).catch(() => {});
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
