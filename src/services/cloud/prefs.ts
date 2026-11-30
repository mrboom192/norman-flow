// Preferences that follow a signed-in user across devices: the ward names and
// ward colors switches, and the ward and ranking list last viewed. Kept in the
// account's auth user metadata (`prefs`), so no database table is needed.
// Signed out, they're saved on the device only (with the app's settings).
import type { RankKind } from "../../analysis/types";
import { useFlow } from "../../store/useFlow";
import { getSupabase } from "./client";

export const accountPrefKeys = [
  "mapWardNames",
  "mapWardFills",
  "ward",
  "rankKind",
  "rankCitywide",
] as const;
export type AccountPrefs = {
  mapWardNames?: boolean;
  mapWardFills?: boolean;
  ward?: number;
  rankKind?: RankKind;
  rankCitywide?: boolean;
};

/** The account's saved preferences from user metadata (unknown values dropped). */
export function readAccountPrefs(metadata: unknown): AccountPrefs {
  const prefs =
    metadata && typeof metadata === "object"
      ? (metadata as { prefs?: unknown }).prefs
      : undefined;
  const out: AccountPrefs = {};
  if (!prefs || typeof prefs !== "object") return out;
  const p = prefs as Record<string, unknown>;
  for (const key of ["mapWardNames", "mapWardFills", "rankCitywide"] as const)
    if (typeof p[key] === "boolean") out[key] = p[key] as boolean;
  if (
    typeof p.ward === "number" &&
    Number.isInteger(p.ward) &&
    p.ward >= 1 &&
    p.ward <= 8
  )
    out.ward = p.ward;
  if (p.rankKind === "collisions" || p.rankKind === "vc" || p.rankKind === "combined")
    out.rankKind = p.rankKind;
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
