// The watch line: the one place its V/C levels are set. Every filter, label,
// chatbot answer and recommendation reads from here (the proxy prompt in
// proxy/src/index.js is plain JS, so __tests__/watch-line.test.ts checks it
// matches). No imports, so any module can use it.

export const watchLevels = {
  /** At or above: over capacity. */
  overCapacity: 1,
  /** At or above (and under over capacity): close to capacity. */
  watchLine: 0.8,
  /** At or above (and under the watch line): early warning. */
  earlyWarning: 0.75,
} as const;

/** "0.80", "0.75", "1.0" as written in labels. */
export const watchLineLabel = watchLevels.watchLine.toFixed(2);
export const earlyWarningLabel = watchLevels.earlyWarning.toFixed(2);
export const overCapacityLabel = watchLevels.overCapacity.toFixed(1);

/** Recommendation 3, word for word everywhere. */
export const watchLineRecommendation = `Track a yearly watch line at V/C ${watchLineLabel}`;

export const isOverCapacity = (vc: number) => vc >= watchLevels.overCapacity;
export const isCloseToCapacity = (vc: number) =>
  vc >= watchLevels.watchLine && vc < watchLevels.overCapacity;
export const isEarlyWarning = (vc: number) =>
  vc >= watchLevels.earlyWarning && vc < watchLevels.watchLine;
