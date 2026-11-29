import { displayRoad } from "../analysis/roads";
import type { RankKind, SegmentResult } from "../analysis/types";
import { buildTablePdf, rowsThatFit } from "./pdf";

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
 * The Rankings list as it's showing (tab, ward, search and sort) on one page.
 * Values are the loaded results, unchanged; ties read "#2 (tie)".
 */
export function rankingsPdf({
  kind,
  scope,
  rows,
  ties,
  dataset,
  view,
  date = new Date(),
}: {
  kind: RankKind;
  /** "Ward 1" or "Citywide". */
  scope: string;
  rows: SegmentResult[];
  ties: Set<number>;
  /** e.g. "Current rankings · City of Norman data through FY26" */
  dataset: string;
  /** Sort and search, e.g. "Sorted by final rank, lowest to highest". */
  view: string;
  date?: Date;
}) {
  const lines = [`${scope} · ${kindLabel[kind]} ranking`, dataset, view];
  const fits = rowsThatFit(lines.length);
  const shown = rows.slice(0, fits);
  const field = rankField[kind];
  return buildTablePdf({
    title: `${kindLabel[kind]} · ${scope}`,
    lines,
    columns: [
      { label: "Rank", width: 56 },
      { label: "Road segment", width: 250 },
      { label: "V/C", width: 44, align: "right" },
      { label: "Collisions", width: 60, align: "right" },
      { label: "Traffic/day", width: 66, align: "right" },
      { label: "Score", width: 44, align: "right" },
    ],
    rows: shown.map((s) => {
      const rank = s[field];
      const ends =
        s.from && s.to
          ? ` (${displayRoad(s.from)} – ${displayRoad(s.to)})`
          : `, segment ${s.index} of ${s.of}`;
      return [
        rank === undefined
          ? "N/A"
          : `#${rank}${ties.has(rank) ? " (tie)" : ""}`,
        `${displayRoad(s.road)}${ends}`,
        n(s.vc, 2),
        n(s.collisions),
        n(s.maxVolume),
        n(s.combinedScore),
      ];
    }),
    note:
      rows.length > shown.length
        ? `Showing ${shown.length} of ${rows.length} segments to fit one page. Download the spreadsheet for every row.`
        : `${rows.length} segment${rows.length === 1 ? "" : "s"}. Score = V/C rank + collision rank; ties share a rank.`,
    footerLeft: "Norman Flow · MIS 3213 Group #5",
    footerRight: date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
  });
}
