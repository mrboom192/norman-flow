// Compare two road segments: a plain-language line for each saying why it
// ranks higher or lower on the combined list. Pure TypeScript. Crash details
// stay police-recorded counts: no causes or suggested fixes.
import type { SegmentGap } from "./dataGaps";
import type { RankSet } from "./roadDetail";

const kindName = { vc: "V/C", collisions: "collision" } as const;

/**
 * "Ranks higher on combined because its V/C rank is 3 places better." for the
 * better road, and the matching "lower … worse" line for the other, using
 * whichever rank (V/C or collision) differs most. Ties and unranked roads
 * get their own line.
 */
export function compareLines(
  a: RankSet,
  b: RankSet,
  scope = "across all wards",
  /** Why each road isn't ranked, when it isn't. */
  gaps: [SegmentGap | undefined, SegmentGap | undefined] = [
    undefined,
    undefined,
  ],
): [string, string] {
  if (a.combined === undefined || b.combined === undefined) {
    const line = (r: RankSet, gap?: SegmentGap) =>
      r.combined === undefined
        ? gap === "collector"
          ? "Not ranked: collector road (City rule)."
          : "Not ranked: no traffic count yet."
        : `Ranked #${r.combined} on combined ${scope}.`;
    return [line(a, gaps[0]), line(b, gaps[1])];
  }
  if (a.combined === b.combined) {
    const tie = `Ties on combined ${scope} (#${a.combined}).`;
    return [tie, tie];
  }
  const aBetter = a.combined < b.combined;
  const diff = (k: "vc" | "collisions") =>
    (b[k] ?? Infinity) - (a[k] ?? Infinity);
  // The part of the score that separates them most.
  const key = Math.abs(diff("vc")) >= Math.abs(diff("collisions"))
    ? "vc"
    : "collisions";
  const places = Math.abs(diff(key));
  const p = `${places} place${places === 1 ? "" : "s"}`;
  const better = `Ranks higher on combined ${scope} because its ${kindName[key]} rank is ${p} better.`;
  const worse = `Ranks lower on combined ${scope} because its ${kindName[key]} rank is ${p} worse.`;
  return aBetter ? [better, worse] : [worse, better];
}
