import { roadLabel } from "../analysis/chatRoads";
import { cityLists, resultsWeight, weightLabel } from "../analysis/rankings";
import { changeText, levelName, levelOf, typeLabel } from "../analysis/roadChanges";
import { citywideRankLabel, segmentRankLines } from "../analysis/rankLines";
import { displayRoad } from "../analysis/roads";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import { Results, SegmentResult } from "../analysis/types";
export async function exportWorkbook(
  result: Results,
  ward?: number | "citywide",
  /** e.g. "Dataset: base data (official 2026 results)." Shown as the first row of each ranking sheet. */
  datasetHeader?: string,
  /** What each imported raw file cleaned and the choice made ("Accepted all 12", "Kept original for 3 of 12…"). */
  cleaning?: string[],
): Promise<Uint8Array> {
  const workbook = XLSX.utils.book_new();
  // What-if settings are printed on every ranking sheet's first row.
  const whatIf = whatIfLine(result);
  if (whatIf) datasetHeader = [datasetHeader, whatIf].filter(Boolean).join(" ");
  const level = levelName(levelOf(result.settings));
  const columns = [
    "Rank",
    "Road segment",
    "V/C ratio",
    "Collisions",
    "Highest traffic count",
    "Count year",
    `${level} capacity`,
    "V/C rank",
    "Collision rank",
    "Combined score",
    // Changed, Construction or Official road change, with the original type.
    "Road change",
    // The City's own spelling, kept for matching against City files.
    "City segment key",
  ];
  const row = (s: SegmentResult, kind: "combined" | "vc" | "collisions") => [
    kind === "combined"
      ? s.combinedRank
      : kind === "vc"
        ? s.vcRank
        : s.collisionRank,
    // One road-name style: "12th Ave NE/SE · Alameda St → Robinson St".
    roadLabel(s),
    s.vc,
    s.collisions,
    s.maxVolume,
    s.volumeYear,
    s.capacity,
    s.vcRank,
    s.collisionRank,
    s.combinedScore,
    changeText(s),
    s.id,
  ];
  for (const n of ward === "citywide"
    ? [0]
    : ward
      ? [ward]
      : [1, 2, 3, 4, 5, 6, 7, 8]) {
    const lists = n === 0 ? cityLists(result) : result.wards[n];
    const data: unknown[][] = [
      ...(datasetHeader ? [[datasetHeader]] : []),
      [
        "Combined",
        ...Array(columns.length).fill(""),
        "V/C ratio",
        ...Array(columns.length).fill(""),
        "Collisions",
      ],
      [...columns, "", ...columns, "", ...columns],
    ];
    for (
      let i = 0;
      i <
      Math.max(lists.combined.length, lists.vc.length, lists.collisions.length);
      i++
    )
      data.push([
        ...(lists.combined[i]
          ? row(lists.combined[i], "combined")
          : Array(columns.length).fill("")),
        "",
        ...(lists.vc[i]
          ? row(lists.vc[i], "vc")
          : Array(columns.length).fill("")),
        "",
        ...(lists.collisions[i] ? row(lists.collisions[i], "collisions") : []),
      ]);
    const sheet = XLSX.utils.aoa_to_sheet(data);
    const block = columns.length + 1;
    sheet["!cols"] = Array.from({ length: block * 3 }, (_, i) => ({
      wch: i % block === 1 ? 44 : 18,
    }));
    XLSX.utils.book_append_sheet(
      workbook,
      sheet,
      n === 0 ? "Citywide" : `Ward ${n}`,
    );
  }
  const plain = (key: string) =>
    key
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/^./, (s) => s.toUpperCase());
  // Each segment's ranks in the app's wording: one line per ward, then
  // citywide for reference (blank for segments that aren't ranked).
  const city = cityLists(result);
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      result.segments.map((s) => {
        const ranked = s.rankable !== false && s.vc !== undefined;
        const lines = ranked
          ? segmentRankLines(result, s, { city })
          : undefined;
        return {
          // Readable name first; the City's Road, From and To stay below.
          "Road segment": roadLabel(s),
          "Road change": changeText(s),
          "Ward ranks": lines
            ? lines.wards.map((w) => w.text).join("\n")
            : "Not ranked",
          [citywideRankLabel]: lines
            ? lines.citywide.text.slice(citywideRankLabel.length + 2)
            : "",
          ...Object.fromEntries(
            Object.entries(s).map(([k, v]) => [
              plain(k),
              typeof v === "object" ? JSON.stringify(v) : v,
            ]),
          ),
        };
      }),
    ),
    "All segments",
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      result.unmatched.map((r) => ({
        Type: r.kind,
        ID: r.id,
        Road: r.road ? displayRoad(r.road) : "",
        "Road (City)": r.road,
        "Source file": r.source,
        Reason: r.reason,
        "Original record": JSON.stringify(r.raw),
      })),
      {
        header: [
          "Type",
          "ID",
          "Road",
          "Road (City)",
          "Source file",
          "Reason",
          "Original record",
        ],
      },
    ),
    "Unmatched",
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ["Setting", "Value"],
      ["Run date", result.runAt],
      ...(datasetHeader ? [["Dataset", datasetHeader]] : []),
      [
        "Capacity preset",
        result.settings.capacityPreset?.name ?? "ACOG 2025 LOS E (default)",
      ],
      ["Input files", result.sources.join("; ")],
      ["Match distance (meters)", result.settings.matchDistance],
      ["Capacity table", JSON.stringify(result.settings.capacities)],
      ["Combined weighting", `${weightLabel(resultsWeight(result))}${resultsWeight(result) === 50 ? " (official)" : " (custom what-if)"}`],
      ["Capacity level", `${level}${level === "LOS E" ? " (official)" : " (what-if)"}`],
      [
        "Road changes",
        roadChangeList(result) || "None",
      ],
      ["Cleaning choices", cleaning?.length ? cleaning.join("; ") : "None (no raw count or crash files imported)"],
      [
        "Ranking rules",
        `Highest historical volume; ${level}; competition ranks (shared ties: 1, 1, 3); combined score = V/C weight × V/C rank + collisions weight × collision rank (×2, so 50/50 is the sum); lowest first; higher V/C breaks score ties.`,
      ],
    ]),
    "Run info",
  );
  const zip = await JSZip.loadAsync(
    XLSX.write(workbook, { type: "array", bookType: "xlsx" }),
  );
  for (const name of Object.keys(zip.files).filter((n) =>
    /^xl\/worksheets\/sheet\d+\.xml$/.test(n),
  )) {
    let xml = await zip.files[name].async("string");
    const rows =
      Number(name.match(/sheet(\d+)/)?.[1]) <= (ward ? 1 : 8)
        ? 2 + (datasetHeader ? 1 : 0)
        : 1;
    const views = `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${rows}" topLeftCell="A${rows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
    xml = /<sheetViews[\s>]/.test(xml)
      ? xml.replace(/<sheetViews[\s\S]*?<\/sheetViews>/, views)
      : xml.replace(/<sheetData[\s>]/, (m) => views + m);
    zip.file(name, xml);
  }
  return zip.generateAsync({ type: "uint8array" });
}

/** "What-if: V/C 55% · Collisions 45% · LOS C capacities · 2 road changes", or "". */
export function whatIfLine(result: Results) {
  const parts: string[] = [];
  const w = resultsWeight(result);
  if (w !== 50) parts.push(`Combined weighting ${weightLabel(w)}`);
  if (levelOf(result.settings) === "c") parts.push("LOS C capacities");
  const changes = result.segments.filter((s) => s.roadChange);
  const mine = changes.filter((s) => !s.roadChange!.official).length;
  const official = changes.length - mine;
  if (mine) parts.push(`${mine} road change${mine === 1 ? "" : "s"} (what-if)`);
  if (official) parts.push(`${official} official road change${official === 1 ? "" : "s"}`);
  if (!parts.length) return "";
  return `${mine || w !== 50 || levelOf(result.settings) === "c" ? "What-if (not the official rankings)" : "Includes"}: ${parts.join(" · ")}.`;
}

/** Every road change: "LINDSEY ST | 03: 2-lane arterial → 4-lane arterial, divided (Construction …)". */
function roadChangeList(result: Results) {
  return result.segments
    .filter((s) => s.roadChange)
    .map((s) => {
      const c = s.roadChange!;
      const extra = [c.reason, c.start || c.end ? `${c.start ?? "?"} to ${c.end ?? "?"}` : ""].filter(Boolean).join(", ");
      return `${s.id}: ${c.originalType} → ${typeLabel(c.type, c.lanes)}${c.official ? " (official)" : ""}${extra ? ` (${extra})` : ""}`;
    })
    .join("; ");
}
