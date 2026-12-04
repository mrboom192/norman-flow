// Combined weighting: a personal what-if that changes only the Combined lists.
// Pure TypeScript. The official ranking is V/C 50% · Collisions 50%, and
// Finalize data always uses it.
import { cleanWeight, officialWeight, rankSegments } from "./rankings";
import type { Results } from "./types";

export { officialWeight };
/** The quick buttons. */
export const weightPresets = [
  { weight: 50, label: "Official 50 / 50" },
  { weight: 70, label: "70 / 30 V/C" },
  { weight: 30, label: "30 / 70 Collisions" },
] as const;
export const weightStep = 5;

/** "Custom weighting: V/C 55% · Collisions 45% – not the official rankings". */
export function weightBanner(weight: number) {
  const w = cleanWeight(weight);
  return `Custom weighting: V/C ${w}% · Collisions ${100 - w}% – not the official rankings`;
}

/**
 * The same results with every ward's Combined list ranked at `weight`. The
 * V/C and collision lists don't change, so nothing else is recalculated.
 */
export function reweight(results: Results, weight: number): Results {
  const w = cleanWeight(weight);
  const wards: Results["wards"] = {};
  for (const key of Object.keys(results.wards)) {
    const ward = Number(key);
    wards[ward] = rankSegments(
      results.segments.filter((s) => s.wards.includes(ward)),
      w,
    );
  }
  const dataOfficial = results.dataOfficial ?? results.official;
  return {
    ...results,
    wards,
    dataOfficial,
    official: Boolean(dataOfficial) && w === officialWeight,
    settings: { ...results.settings, combinedWeight: w },
  };
}
