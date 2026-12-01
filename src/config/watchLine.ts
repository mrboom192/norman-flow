// The watch line: the V/C number for the Watch list. 0.80 is the team's
// suggestion (the default, and the number in "Notes on the data"); people can
// set their own (the `watchLine` setting in the store, `useWatchLine()`), and
// every list, label, chart, filter, export and help text follows it. Over
// capacity stays fixed at 1.0. The proxy prompt in proxy/src/index.js is
// plain JS, so __tests__/watch-line.test.ts checks it. No imports, so any
// module can use it.

export const watchLevels = {
  /** At or above: over capacity. Fixed. */
  overCapacity: 1,
  /** The team's suggested watch line (the default setting). */
  watchLine: 0.8,
} as const;

/** The default watch line (the team's suggestion). */
export const defaultWatchLine = watchLevels.watchLine;
/** Limits and step for the setting. */
export const watchLineMin = 0.05;
export const watchLineMax = 1.5;
export const watchLineStep = 0.05;

/** "0.80", "1.25": a watch line as written in labels (2 decimals). */
export const formatWatchLine = (line: number) => line.toFixed(2);

/** The team's suggested line as written in labels ("0.80"). */
export const watchLineLabel = formatWatchLine(defaultWatchLine);
export const overCapacityLabel = watchLevels.overCapacity.toFixed(1);

/**
 * Notes on the data, word for word everywhere. The team's suggestion: it
 * stays 0.80 whatever the user sets.
 */
export const watchLineRecommendation = `Track a yearly watch line at V/C ${watchLineLabel}`;

/** A saved or typed value as a valid watch line (2 decimals), or null. */
export function cleanWatchLine(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 100) / 100;
  return rounded >= watchLineMin && rounded <= watchLineMax ? rounded : null;
}

/** Typed text as a watch line, or a short message saying what's wrong. */
export function parseWatchLine(
  text: string,
): { value: number } | { error: string } {
  const t = text.trim().replace(",", ".");
  if (!t) return { error: "Enter a number." };
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return { error: "Numbers only." };
  const value = cleanWatchLine(Number(t));
  return value === null
    ? {
        error: `Use ${formatWatchLine(watchLineMin)} to ${formatWatchLine(watchLineMax)}.`,
      }
    : { value };
}

/** One step up or down (0.05), kept inside the limits. */
export function stepWatchLine(line: number, direction: 1 | -1) {
  const next = Math.round((line + direction * watchLineStep) * 100) / 100;
  return Math.min(watchLineMax, Math.max(watchLineMin, next));
}

export const isOverCapacity = (vc: number) => vc >= watchLevels.overCapacity;
/** On the Watch list: at or above the watch line. */
export const isOnWatchList = (vc: number, line: number = defaultWatchLine) =>
  vc >= line;
/** At or above the watch line but under over capacity (empty when the line is 1.0 or more). */
export const isCloseToCapacity = (vc: number, line: number = defaultWatchLine) =>
  vc >= line && vc < watchLevels.overCapacity;
/** The Watch list's over-capacity group: over capacity and at or above the line. */
export const isOverOnWatchList = (vc: number, line: number = defaultWatchLine) =>
  isOverCapacity(vc) && vc >= line;

/** "your setting" note for help text, empty at the default. */
export const watchLineNote = (line: number) =>
  line === defaultWatchLine
    ? ""
    : ` (your setting; the team suggests ${watchLineLabel})`;

/**
 * Help text with the watch line in it: "{watchLine}" becomes the line in use
 * ("0.75") and "{watchLineNote}" the "(your setting…)" note when it isn't
 * the default.
 */
export function fillWatchLine(text: string, line: number = defaultWatchLine) {
  return text
    .replaceAll("{watchLineNote}", watchLineNote(line))
    .replaceAll("{watchLine}", formatWatchLine(line));
}
