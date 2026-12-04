import { displayRoad } from "../analysis/roads";
import type { RankKind, SegmentResult } from "../analysis/types";
import {
  defaultWatchLine,
  formatWatchLine,
  isCloseToCapacity,
  isOverCapacity,
} from "../config/watchLine";
import { buildTablePdf } from "./pdf";
import { scoreText, weightLabel } from "../analysis/rankings";
import { changeTag } from "../analysis/roadChanges";

const kindLabel: Record<RankKind, string> = {
  collisions: "Collisions",
  vc: "V/C ratio",
  combined: "Combined",
};
const rankField = {
  collisions: "collisionRank",
  vc: "vcRank",
  combined: "combinedRank",
} as const;
const n = (value: number | undefined | null, decimals?: number) =>
  value == null
    ? "N/A"
    : decimals === undefined
      ? value.toLocaleString("en-US")
      : value.toFixed(decimals);

/**
 * The Rankings list as it's showing (ranking type, ward or Citywide, search
 * and sort), every row, over as many pages as needed. Values are the loaded
 * results, unchanged; ties read "#2 (tie)".
 */
export function rankingsPdf({
  kind,
  scope,
  rows,
  ties,
  dataDate,
  view,
  watchLine = defaultWatchLine,
  partialYear,
  weight = 50,
  whatIf,
}: {
  /** The Combined weighting (V/C %), printed on the page. */
  weight?: number;
  /** "What-if (not the official rankings): …" when any what-if is on. */
  whatIf?: string;
  kind: RankKind;
  /** "Ward 1" or "Citywide". */
  scope: string;
  rows: SegmentResult[];
  ties: Set<number>;
  /** e.g. "FY26 data · Updated Nov 24, 2026" */
  dataDate: string;
  /** Sort and search, e.g. "Sorted by final rank, lowest to highest". */
  view: string;
  /** The watch line in use (the user's setting), for the Status column. */
  watchLine?: number;
  /** "2026 is a partial year. Crashes only run through Aug 11, 2026, …" */
  partialYear?: string;
}) {
  const field = rankField[kind];
  return buildTablePdf({
    title: "Norman Flow",
    lines: [
      `${scope} · ${kindLabel[kind]} ranking`,
      dataDate,
      `${view} · Watch line V/C ${formatWatchLine(watchLine)}`,
      `Combined weighting: ${weightLabel(weight)}${weight === 50 ? " (official)" : " (custom)"}`,
      ...(whatIf ? [whatIf] : []),
      ...(partialYear ? [`Crashes: ${partialYear}`] : []),
    ],
    columns: [
      { label: "Rank", width: 52 },
      { label: "Road", width: 92 },
      { label: "From → To", width: 150 },
      { label: "V/C", width: 40, align: "right" },
      { label: "Crashes", width: 50, align: "right" },
      { label: "Combined", width: 56, align: "right" },
      { label: "Status", width: 84 },
    ],
    rows: rows.map((s) => {
      const rank = s[field];
      return [
        rank === undefined
          ? "N/A"
          : `#${rank}${ties.has(rank) ? " (tie)" : ""}`,
        displayRoad(s.road),
        s.from && s.to
          ? `${displayRoad(s.from)} → ${displayRoad(s.to)}`
          : `Segment ${s.index} of ${s.of}`,
        n(s.vc, 2),
        n(s.collisions),
        scoreText(s.combinedScore, weight),
        (s.vc == null
          ? "No count yet"
          : isOverCapacity(s.vc)
            ? "Over capacity"
            : isCloseToCapacity(s.vc, watchLine)
              ? "Watch list"
              : "Room to spare") +
          (s.roadChange
            ? ` · ${changeTag(s.roadChange)} (was ${s.roadChange.originalType})`
            : ""),
      ];
    }),
    note: `${rows.length} segment${rows.length === 1 ? "" : "s"}. ${
      weight === 50
        ? "Combined = V/C rank + collision rank"
        : `Combined = ${weight}% × V/C rank + ${100 - weight}% × collision rank (×2)`
    }, lowest first; ties share a rank.`,
    footerLeft: "Norman Flow · MIS 3213 Group #5",
    footerRight: dataDate.replace(/^.*Updated /, "Data updated "),
  });
}
