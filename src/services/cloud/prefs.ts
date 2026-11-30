// Map preferences that follow a signed-in user across devices: the ward names
// and ward colors switches. Kept in the account's auth user metadata
// (`prefs`), so no database table is needed. Signed out, they're saved on the
// device only (with the rest of the app's settings).
import { useFlow } from "../../store/useFlow";
import { getSupabase } from "./client";

export const accountPrefKeys = ["mapWardNames", "mapWardFills"] as const;
export type AccountPrefs = Partial<
  Record<(typeof accountPrefKeys)[number], boolean>
>;

/** The account's saved preferences from user metadata (unknown values dropped). */
export function readAccountPrefs(metadata: unknown): AccountPrefs {
  const prefs =
    metadata && typeof metadata === "object"
      ? (metadata as { prefs?: unknown }).prefs
      : undefined;
  const out: AccountPrefs = {};
  if (prefs && typeof prefs === "object")
    for (const key of accountPrefKeys) {
      const value = (prefs as Record<string, unknown>)[key];
      if (typeof value === "boolean") out[key] = value;
    }
  return out;
}

/** On sign-in: use the account's choices on this device. */
export function applyAccountPrefs(metadata: unknown) {
  const prefs = readAccountPrefs(metadata);
  if (Object.keys(prefs).length) useFlow.setState(prefs);
}

/** Sets preferences on the device and, when signed in, in the account. */
export async function setAccountPrefs(prefs: AccountPrefs) {
  useFlow.setState(prefs);
  const client = getSupabase();
  if (!client || !useFlow.getState().cloudUser) return;
  const state = useFlow.getState();
  await client.auth
    .updateUser({
      data: {
        prefs: Object.fromEntries(accountPrefKeys.map((k) => [k, state[k]])),
      },
    })
    .catch(() => {});
}
