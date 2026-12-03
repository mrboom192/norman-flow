import { roadLabel } from "../analysis/chatRoads";
import { rankSegments } from "../analysis/rankings";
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
): Promise<Uint8Array> {
  const workbook = XLSX.utils.book_new();
  const columns = [
    "Rank",
    "Road segment",
    "V/C ratio",
    "Collisions",
    "Highest traffic count",
    "Count year",
    "LOS E capacity",
    "V/C rank",
    "Collision rank",
    "Combined score",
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
    s.id,
  ];
  for (const n of ward === "citywide"
    ? [0]
    : ward
      ? [ward]
      : [1, 2, 3, 4, 5, 6, 7, 8]) {
    const lists = n === 0 ? rankSegments(result.segments) : result.wards[n];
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
  const city = rankSegments(result.segments);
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
      ["Lane overrides", JSON.stringify(result.settings.laneOverrides)],
      [
        "Ranking rules",
        "Highest historical volume; LOS E; competition ranks (shared ties: 1, 1, 3); lowest combined sum first; higher V/C breaks score ties.",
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
