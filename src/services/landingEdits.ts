// "Try your own numbers" on /landing: the user's edits, undo history and
// saved versions, kept only in this browser (localStorage). Nothing is sent
// to a server, and the app's own data never changes.
import type { Overrides } from "../analysis/landing";

export type SavedLandingVersion = {
  id: string;
  name: string;
  savedAt: string;
  overrides: Overrides;
};
export type LandingEdits = {
  overrides: Overrides;
  /** Earlier states, newest last (Undo). */
  history: Overrides[];
  versions: SavedLandingVersion[];
};

export const landingStorageKey = "nf-landing-edits-v1";
export const historyLimit = 50;
export const emptyEdits: LandingEdits = { overrides: {}, history: [], versions: [] };

const storage = () =>
  typeof window !== "undefined" && window.localStorage ? window.localStorage : null;

export function loadEdits(): LandingEdits {
  try {
    const raw = storage()?.getItem(landingStorageKey);
    if (!raw) return emptyEdits;
    const parsed = JSON.parse(raw) as Partial<LandingEdits>;
    return {
      overrides: parsed.overrides ?? {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(-historyLimit) : [],
      versions: Array.isArray(parsed.versions) ? parsed.versions : [],
    };
  } catch {
    return emptyEdits;
  }
}

export function saveEdits(edits: LandingEdits) {
  try {
    storage()?.setItem(landingStorageKey, JSON.stringify(edits));
  } catch {
    // Storage full or blocked: edits still work for this visit.
  }
}

/** Drops empty entries, so "no edits" is always `{}`. */
export function cleanOverrides(overrides: Overrides): Overrides {
  return Object.fromEntries(
    Object.entries(overrides).filter(([, v]) => v && Object.keys(v).length),
  );
}

/** A new state with `next` as the edits and the old ones on the Undo stack. */
export function pushEdit(edits: LandingEdits, next: Overrides): LandingEdits {
  return {
    ...edits,
    overrides: cleanOverrides(next),
    history: [...edits.history, edits.overrides].slice(-historyLimit),
  };
}

export function undoEdit(edits: LandingEdits): LandingEdits {
  if (!edits.history.length) return edits;
  return {
    ...edits,
    overrides: edits.history[edits.history.length - 1],
    history: edits.history.slice(0, -1),
  };
}
