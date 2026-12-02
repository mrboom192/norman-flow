// What a V/C ratio or a collision count means, for one road or in general:
// the text of the explanation sheet that opens when a number is tapped.
// Pure TypeScript. Counts only: never causes or severity.
import { crashCleaning } from "../config/crashCleaning";
import {
  formatWatchLine,
  overCapacityLabel,
  watchLevels,
} from "../config/watchLine";
import { roadLabel } from "./chatRoads";
import type { SegmentResult } from "./types";

export type MetricKind = "vc" | "collisions";

export type MetricExplanation = {
  title: string;
  /** The one-line definition, shown first. */
  definition: string;
  /** The road the numbers are for, if any. */
  road?: string;
  /** "18,075 ÷ 17,100 = 1.06" */
  math?: string;
  /** This road's numbers and what they mean, one line each. */
  lines: string[];
  /** The Glossary term for "More in the Glossary". */
  glossaryTerm: string;
};

const n = (x: number) => Math.round(x).toLocaleString("en-US");

/** "2016–2026", from the crash records' date range. */
export function crashYearsText() {
  const years = crashCleaning.dateRange.match(/\d{4}/g) ?? [];
  return years.length >= 2
    ? `${years[0]}–${years[years.length - 1]}`
    : (years[0] ?? "");
}

export function explainMetric(
  kind: MetricKind,
  segment: SegmentResult | undefined,
  watchLine: number,
): MetricExplanation {
  const road = segment ? roadLabel(segment) : undefined;
  const line = formatWatchLine(watchLine);
  const over = overCapacityLabel;
  if (kind === "vc") {
    // 3 decimals when 2 would round onto a line (0.797 isn't "0.80").
    const shown = (v: number) => {
      const two = Number(v.toFixed(2));
      return [watchLine, watchLevels.overCapacity].some(
        (l) => v < l && two >= l,
      )
        ? v.toFixed(3)
        : v.toFixed(2);
    };
    const lines: string[] = [];
    let math: string | undefined;
    if (segment) {
      const { maxVolume, capacity, vc } = segment;
      if (vc != null && maxVolume != null && capacity != null) {
        math = `${n(maxVolume)} ÷ ${n(capacity)} = ${shown(vc)}`;
        lines.push(
          `Highest daily traffic count: ${n(maxVolume)} vehicles${segment.volumeYear ? ` (FY${String(segment.volumeYear).slice(-2)})` : ""}.`,
        );
        lines.push(
          `Road capacity at LOS E: ${n(capacity)} vehicles a day${segment.facility ? `, for a ${segment.facility}` : ""}.`,
        );
        lines.push(
          vc >= watchLevels.overCapacity
            ? `At ${shown(vc)}, this road is over capacity.`
            : vc >= watchLine
              ? `At ${shown(vc)}, this road is on the watch list (${line} or higher).`
              : `At ${shown(vc)}, this road is below the watch line (${line}).`,
        );
      } else {
        lines.push(
          "This road has no usable traffic count yet, so it has no V/C ratio.",
        );
        if (segment.facility)
          lines.push(`Lane type: ${segment.facility}.`);
      }
    }
    lines.push(
      `${over} means the road carries as many vehicles a day as its capacity; above ${over} is over capacity.`,
    );
    lines.push(
      `The watch line (${line}) marks roads close to capacity: V/C ${line} or higher.`,
    );
    return {
      title: "V/C ratio",
      definition:
        "V/C = highest daily traffic count ÷ road capacity at LOS E.",
      road,
      math,
      lines,
      glossaryTerm: "V/C ratio",
    };
  }
  const years = crashYearsText();
  const lines: string[] = [];
  if (segment)
    lines.push(
      segment.collisions != null
        ? `This road: ${n(segment.collisions)} police-recorded ${segment.collisions === 1 ? "crash" : "crashes"}.`
        : "This road isn’t ranked, so it has no published crash count.",
    );
  lines.push(
    "How crashes are placed: each crash goes on the street it was reported on, at the reported distance and direction from the nearest cross street.",
  );
  return {
    title: "Collisions",
    definition: `Police-recorded crashes placed on this segment, ${years}.`,
    road,
    lines,
    glossaryTerm: "Collision / crash",
  };
}
