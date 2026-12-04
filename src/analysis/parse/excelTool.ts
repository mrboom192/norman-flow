import * as XLSX from "xlsx";

/**
 * The Norman Flow Excel tool (Norman_Flow_Macro_Enabled.xlsm) after "Update
 * Rankings": read its Segments, Combined Rankings, V-C Rankings and Collision
 * Rankings sheets and build exactly the rows of norman_flow_rankings.csv (the
 * Colab notebook's results file), so both go through the same reader. Values
 * are copied as they are; nothing is recalculated. Other sheets (Start Here,
 * Ward View, Data Report, File Format Guide, hidden raw sheets…) are allowed and
 * ignored. Pure TypeScript.
 */
export const excelToolSheets = [
  "Segments",
  "Combined Rankings",
  "V-C Rankings",
  "Collision Rankings",
] as const;

/** The results-file columns, in the CSV's order. */
const columns = [
  "key",
  "road",
  "from_street",
  "to_street",
  "miles",
  "wards",
  "volume",
  "facility",
  "lane_source",
  "capacity",
  "vc",
  "collisions",
  "status",
  "ward_ranks",
  "city_vc_rank",
  "city_coll_rank",
  "city_combined_number",
  "city_combined_rank",
] as const;

// Segments-sheet header for each column (matched ignoring case and spaces).
const segmentHeaders: Record<string, string[]> = {
  key: ["Segment key"],
  road: ["Road"],
  from_street: ["From"],
  to_street: ["To"],
  miles: ["Length (mi)"],
  wards: ["Wards touched"],
  volume: ["Highest volume (vpd)"],
  facility: ["Facility used"],
  lane_source: ["Lane source"],
  capacity: ["LOS E capacity (vpd)", "LOS E capacity"],
  vc: ["V/C (LOS E)", "V/C"],
  collisions: ["Collisions (all)", "Collisions"],
  status: ["Status"],
  city_vc_rank: ["Citywide V/C rank"],
  city_coll_rank: ["Citywide collision rank"],
  city_combined_number: ["Citywide combined number"],
  city_combined_rank: ["Citywide combined rank"],
};

const norm = (s: unknown) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/\s+/g, "");
const rowsOf = (sheet: XLSX.WorkSheet | undefined) =>
  sheet
    ? XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: true,
        blankrows: false,
        defval: "",
      })
    : [];

/** True for the Excel tool workbook (it has the four ranking sheets; any other sheets are fine). */
export function isExcelToolWorkbook(bytes: Uint8Array) {
  try {
    const names = XLSX.read(bytes, {
      type: "array",
      bookSheets: true,
    }).SheetNames;
    return excelToolSheets.every((s) => names.includes(s));
  } catch {
    return false;
  }
}

/**
 * Ward blocks on a ranking sheet ("Ward 1 (12 ranked segments)", a header
 * row, then one row per segment): ward → segment key → the value in the
 * first column (the rank).
 */
function wardBlocks(rows: unknown[][]) {
  const wards = new Map<number, Map<string, number>>();
  let ward = 0;
  let keyCol = -1;
  for (const row of rows) {
    const first = String(row[0] ?? "");
    const heading = first.match(/^Ward\s+(\d)\b/);
    if (heading) {
      ward = Number(heading[1]);
      wards.set(ward, new Map());
      keyCol = -1;
      continue;
    }
    if (!ward) continue;
    const at = row.findIndex((c) => norm(c) === "segmentkey");
    if (at >= 0) {
      keyCol = at;
      continue;
    }
    const rank = Number(row[0]);
    const key = keyCol >= 0 ? String(row[keyCol] ?? "").trim() : "";
    if (key && Number.isFinite(rank) && rank > 0)
      wards.get(ward)!.set(key, rank);
  }
  return wards;
}

export class ExcelToolError extends Error {}

/** The results-file rows from an Excel tool workbook. */
export function excelToolRankingRows(bytes: Uint8Array) {
  const book = XLSX.read(bytes, {
    type: "array",
    sheets: [...excelToolSheets],
  });
  const missing = excelToolSheets.filter((s) => !book.Sheets[s]);
  if (missing.length)
    throw new ExcelToolError(
      `This Excel file is missing the ${missing.join(", ")} sheet${missing.length === 1 ? "" : "s"}. Choose the Norman Flow Excel tool after clicking Update Rankings.`,
    );

  const segments = rowsOf(book.Sheets.Segments);
  const header = (segments[0] ?? []).map(norm);
  const col = (name: string) =>
    segmentHeaders[name]
      .map((h) => header.indexOf(norm(h)))
      .find((i) => i >= 0) ?? -1;
  const at = Object.fromEntries(
    Object.keys(segmentHeaders).map((k) => [k, col(k)]),
  );
  const absent = ["key", "road", "vc", "volume", "capacity", "status"].filter(
    (k) => at[k] < 0,
  );
  if (absent.length)
    throw new ExcelToolError(
      `The Segments sheet is missing columns the app needs (${absent.join(", ")}).`,
    );

  const combined = wardBlocks(rowsOf(book.Sheets["Combined Rankings"]));
  const vcRanks = wardBlocks(rowsOf(book.Sheets["V-C Rankings"]));
  const collisionRanks = wardBlocks(rowsOf(book.Sheets["Collision Rankings"]));
  if (!combined.size)
    throw new ExcelToolError(
      "The Combined Rankings sheet has no ward lists. Open the workbook in Excel, click Update Rankings, save it, then choose it again.",
    );

  const rows: Record<string, unknown>[] = [];
  for (const r of segments.slice(1)) {
    const value = (name: string) => (at[name] >= 0 ? r[at[name]] : "");
    const key = String(value("key") ?? "").trim();
    const status = String(value("status") ?? "");
    // The results file lists only ranked (verified) segments.
    if (!key || !/^verified/i.test(status)) continue;
    const vc = Number(value("vc"));
    if (!Number.isFinite(vc) || value("vc") === "")
      throw new ExcelToolError(
        `${key} has no V/C value. Open the workbook in Excel, click Update Rankings, save it, then choose it again.`,
      );
    const wardRanks = [...combined.entries()]
      .filter(([, list]) => list.has(key))
      .sort(([a], [b]) => a - b)
      .map(([ward, list]) => `Ward ${ward}:${list.get(key)}`);
    // The three ranking sheets must agree on which wards rank this segment.
    for (const [ward] of combined)
      if (
        combined.get(ward)!.has(key) !==
          (vcRanks.get(ward)?.has(key) ?? false) ||
        combined.get(ward)!.has(key) !==
          (collisionRanks.get(ward)?.has(key) ?? false)
      )
        throw new ExcelToolError(
          `The ranking sheets disagree about ${key} in Ward ${ward}. Click Update Rankings in Excel, save, and choose the file again.`,
        );
    const row: Record<string, unknown> = {};
    for (const c of columns)
      row[c] = c === "ward_ranks" ? wardRanks.join("; ") : (value(c) ?? "");
    rows.push(row);
  }
  if (!rows.length)
    throw new ExcelToolError(
      "No ranked segments were found in the Segments sheet. Click Update Rankings in Excel, save, and choose the file again.",
    );
  return rows;
}

/**
 * The same rows as an in-memory workbook with the results file's columns, so
 * the existing results-file reader can read them unchanged (numbers keep full
 * precision; a CSV round-trip could round V/C).
 */
export function excelToolAsResultsFile(bytes: Uint8Array) {
  const rows = excelToolRankingRows(bytes);
  const sheet = XLSX.utils.json_to_sheet(rows, { header: [...columns] });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Results");
  return {
    rows: rows.length,
    bytes: new Uint8Array(
      XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer,
    ),
  };
}
