// The Glossary's numbers ({segments}, {ranked}, {overCapacity}…), counted
// from the loaded data, so the definitions follow every upload. Pure.
import type { GlossaryNumbers } from "../config/glossary";
import { isOverCapacity } from "../config/watchLine";
import { roadLabel } from "./chatRoads";
import { gapCounts } from "./dataGaps";
import { rankSegments } from "./rankings";
import type { Results } from "./types";

export function glossaryNumbers(results: Results | null): GlossaryNumbers | undefined {
  if (!results) return undefined;
  const unique = [...new Map(results.segments.map((s) => [s.id, s])).values()];
  const vc = rankSegments(results.segments).vc;
  const over = vc.filter((s) => isOverCapacity(s.vc!));
  const gaps = gapCounts(unique);
  return {
    segments: unique.length,
    roads: new Set(unique.map((s) => s.road)).size,
    ranked: vc.length,
    noCount: gaps["no-count"],
    collectors: gaps.collector,
    overCapacity: !over.length
      ? "No ranked segment is over capacity right now."
      : over.length === 1
        ? `Only ${roadLabel(over[0])} (${over[0].vc!.toFixed(2)}) is over capacity.`
        : `${over.length} segments are over capacity, led by ${roadLabel(over[0])} (${over[0].vc!.toFixed(2)}).`,
  };
}
