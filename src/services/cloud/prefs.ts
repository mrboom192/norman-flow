// Preferences that follow a signed-in user across devices: the ward names and
// ward colors switches, ward opacity and borders (all wards and per ward),
// the ward and ranking list last viewed, and the watch line. Kept in the
// account's auth user metadata (`prefs`), so no database table is needed.
// Signed out, they're saved on the device only (with the app's settings).
import {
  type LayerStyle,
  normalizeLayerStyles,
  normalizeWardOverrides,
  type WardOverrides,
} from "../../analysis/mapLayers";
import type { RankKind } from "../../analysis/types";
import { cleanWatchLine } from "../../config/watchLine";
import { useFlow } from "../../store/useFlow";
import { getSupabase } from "./client";

export const accountPrefKeys = [
  "mapWardNames",
  "mapWardFills",
  "ward",
  "rankKind",
  "rankCitywide",
  "wardOverrides",
  "watchLine",
] as const;
export type AccountPrefs = {
  /** Ward opacity and border for all wards, and per-ward overrides. */
  wardAll?: LayerStyle;
  wardOverrides?: WardOverrides;
  mapWardNames?: boolean;
  mapWardFills?: boolean;
  ward?: number;
  rankKind?: RankKind;
  rankCitywide?: boolean;
  /** The watch line (V/C), 0.05 to 1.50. */
  watchLine?: number;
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
  const line = cleanWatchLine(p.watchLine);
  if (line !== null) out.watchLine = line;
  if (p.wardAll && typeof p.wardAll === "object")
    out.wardAll = normalizeLayerStyles({ wards: p.wardAll }).wards;
  if (p.wardOverrides && typeof p.wardOverrides === "object")
    out.wardOverrides = normalizeWardOverrides(p.wardOverrides);
  return out;
}

/** On sign-in: use the account's choices on this device. */
export function applyAccountPrefs(metadata: unknown) {
  const prefs = readAccountPrefs(metadata);
  if (Object.keys(prefs).length) useFlow.setState(toState(prefs));
}

/** Account preferences as store fields (wardAll is the wards layer style). */
function toState({ wardAll, ...rest }: AccountPrefs) {
  return wardAll
    ? {
        ...rest,
        mapLayerStyles: { ...useFlow.getState().mapLayerStyles, wards: wardAll },
      }
    : rest;
}

/** Sets preferences on the device and, when signed in, in the account. */
export async function setAccountPrefs(prefs: AccountPrefs) {
  useFlow.setState(toState(prefs));
  const client = getSupabase();
  if (!client || !useFlow.getState().cloudUser) return;
  const state = useFlow.getState();
  await client.auth
    .updateUser({
      data: {
        prefs: {
          ...Object.fromEntries(accountPrefKeys.map((k) => [k, state[k]])),
          wardAll: state.mapLayerStyles.wards,
        },
      },
    })
    .catch(() => {});
}
