// Home's "For you" section: pinned roads and wards, and the road pages
// opened most recently. Pure TypeScript (the store and the Supabase sync
// call these), so the rules are unit-tested.

export type HomePin =
  { type: "road"; id: string } | { type: "ward"; ward: number };

/** At most six pins. */
export const maxPins = 6;
/** The last three road pages opened. */
export const maxRecent = 3;

export const pinKey = (pin: HomePin) =>
  pin.type === "road" ? `road:${pin.id}` : `ward:${pin.ward}`;

export const samePin = (a: HomePin, b: HomePin) => pinKey(a) === pinKey(b);

export const isPinned = (pins: readonly HomePin[], pin: HomePin) =>
  pins.some((p) => samePin(p, pin));

/** Adds a pin at the end (no duplicates); returns null when six are pinned. */
export function addPin(pins: readonly HomePin[], pin: HomePin) {
  if (isPinned(pins, pin)) return [...pins];
  if (pins.length >= maxPins) return null;
  return [...pins, pin];
}

export const removePin = (pins: readonly HomePin[], pin: HomePin) =>
  pins.filter((p) => !samePin(p, pin));

/** Moves the pin at `index` up (-1) or down (+1). */
export function movePin(pins: readonly HomePin[], index: number, by: -1 | 1) {
  const to = index + by;
  if (index < 0 || index >= pins.length || to < 0 || to >= pins.length)
    return [...pins];
  const next = [...pins];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Puts a road page first in recently viewed (newest first, three at most). */
export const noteRecent = (recent: readonly string[], id: string) =>
  [id, ...recent.filter((r) => r !== id)].slice(0, maxRecent);

/** Cleans saved or synced values: unknown shapes, duplicates and extras dropped. */
export function normalizePins(value: unknown): HomePin[] {
  if (!Array.isArray(value)) return [];
  const out: HomePin[] = [];
  for (const v of value) {
    const pin =
      v && typeof v === "object" && (v as HomePin).type === "road"
        ? typeof (v as { id?: unknown }).id === "string"
          ? ({ type: "road", id: (v as { id: string }).id } as const)
          : null
        : v &&
            typeof v === "object" &&
            (v as HomePin).type === "ward" &&
            Number.isInteger((v as { ward?: unknown }).ward) &&
            (v as { ward: number }).ward >= 1 &&
            (v as { ward: number }).ward <= 8
          ? ({ type: "ward", ward: (v as { ward: number }).ward } as const)
          : null;
    if (pin && !isPinned(out, pin)) out.push(pin);
    if (out.length === maxPins) break;
  }
  return out;
}

export function normalizeRecent(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((v): v is string => typeof v === "string")),
  ].slice(0, maxRecent);
}
