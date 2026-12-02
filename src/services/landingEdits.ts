// "Try your own numbers" and uploads on /landing: the user's edits, the
// crashes their uploads added, and the Undo history. Kept in memory only:
// nothing is saved in the browser or sent to a server, so a refresh or
// leaving the page brings back the City's data. The app's data never changes.
import type { Overrides } from "../analysis/landing";
import type { CrashPoint } from "../analysis/types";

export type LandingState = {
  overrides: Overrides;
  /** Crashes added by uploads on this page (so the same crash never counts twice). */
  addedCrashes: CrashPoint[];
};
export type LandingEdits = LandingState & {
  /** Earlier states, newest last (Undo). */
  history: LandingState[];
};

export const historyLimit = 50;
export const emptyEdits: LandingEdits = { overrides: {}, addedCrashes: [], history: [] };

/** Edits or uploads are on (the lists aren't the City's). */
export const hasChanges = (e: LandingState) =>
  Object.keys(e.overrides).length > 0 || e.addedCrashes.length > 0;

/** Drops empty entries, so "no edits" is always `{}`. */
export function cleanOverrides(overrides: Overrides): Overrides {
  return Object.fromEntries(
    Object.entries(overrides).filter(([, v]) => v && Object.keys(v).length),
  );
}

/** A new state with `next` as the edits and the old ones on the Undo stack. */
export function pushEdit(
  edits: LandingEdits,
  next: Overrides,
  addedCrashes: CrashPoint[] = edits.addedCrashes,
): LandingEdits {
  return {
    overrides: cleanOverrides(next),
    addedCrashes,
    history: [
      ...edits.history,
      { overrides: edits.overrides, addedCrashes: edits.addedCrashes },
    ].slice(-historyLimit),
  };
}

export function undoEdit(edits: LandingEdits): LandingEdits {
  if (!edits.history.length) return edits;
  const last = edits.history[edits.history.length - 1];
  return { ...last, history: edits.history.slice(0, -1) };
}
