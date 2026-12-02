// "Fix file format": rearranges a correct traffic count or crash file whose
// LAYOUT differs from what Norman Flow, the Excel tool and Colab expect
// (column order, header names, extra columns, sheet name, header on a later
// row, CSV instead of xlsx) into the accepted layout. The data itself never
// changes: cells are copied as they are (same type, value and number
// format; no trimming, rounding or date reformatting), in the same row
// order, and every copied value is checked against the original before the
// file can be downloaded. Runs in the browser; nothing is uploaded.
// Pure TypeScript (SheetJS), so it runs in tests.
import * as XLSX from "xlsx";
import { detectSheet, yearIn } from "../analysis/rawUpdate";
import type { Picked } from "./files";

export const formatHelp =
  "This only rearranges your columns. Your data stays exactly the same. Typo fixes are optional and listed in a change log.";

export type FileKind = "counts" | "crashes";
export type Field = {
  /** The accepted column name, exactly as the layout spells it. */
  name: string;
  required: boolean;
  /** Other names seen in City files and common spellings. */
  aliases: string[];
  /** For unclear headers: the share of sample values that fit this column. */
  looks?: (v: string) => boolean;
};

const isLat = (v: string) => /^-?\d+(\.\d+)?$/.test(v.trim()) && Math.abs(Number(v) - 35.2) < 1.5;
const isLon = (v: string) => /^-?\d+(\.\d+)?$/.test(v.trim()) && Math.abs(Number(v) + 97.4) < 1.5;
const isVolume = (v: string) => /\d\s*vpd/i.test(v) || /^\d{3,6}$/.test(v.trim());
const isAccident = (v: string) => /^\d{4}-\d{4,}$/.test(v.trim());
const isDateTime = (v: string) =>
  /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/.test(v.trim()) || /^\d{5}(\.\d+)?$/.test(v.trim());
const isYear = (v: string) => /^(19|20)\d\d$/.test(v.trim());
const isFromAt = (v: string) => /^(from|at)$/i.test(v.trim());
const isDirection = (v: string) =>
  /^(direction)?(north|south|east|west|[nsew]b?)$/i.test(v.trim());
const isLocalId = (v: string) => /^\d{5}-\d+$/.test(v.trim());

/** The accepted layouts: the City's count export and crash export. */
export const layouts: Record<FileKind, { sheet: (year?: number) => string; fields: Field[] }> = {
  counts: {
    // The year in the sheet name, so the importer and the Excel tool read it.
    sheet: (year) => (year ? `FY${String(year).slice(-2)}` : "Sheet1"),
    fields: [
      { name: "LOCAL_ID", required: true, aliases: ["Loc ID", "Local ID", "Location ID", "Station", "Station ID", "Site ID", "Count ID", "ID"], looks: isLocalId },
      { name: "COUNTY", required: false, aliases: ["County"] },
      { name: "COMMUNITY", required: false, aliases: ["Community", "City", "Town"] },
      { name: "ON_ROAD", required: true, aliases: ["On", "On Road", "Road", "Street", "On Street", "Route", "Location", "Road Name", "Street Name"] },
      { name: "FROM", required: true, aliases: ["From", "From Street", "From Road", "Begin", "Start"] },
      { name: "TO", required: true, aliases: ["To", "To Street", "To Road", "End"] },
      { name: "DIR", required: false, aliases: ["Dir", "Direction", "Directions"] },
      { name: "LATITUDE", required: true, aliases: ["Latitude", "Lat", "Y"], looks: isLat },
      { name: "LONGITUDE", required: true, aliases: ["Longitude", "Lon", "Long", "Lng", "X"], looks: isLon },
      { name: "LATEST_COUNT", required: true, aliases: ["Latest", "Latest Count", "Count", "AADT", "ADT", "Daily Volume", "Volume", "Traffic Volume", "Total Volume", "24 Hr Count", "VPD", "Column1"], looks: isVolume },
      { name: "LATEST_DATE", required: false, aliases: ["Latest Date", "Count Date", "Date"] },
      { name: "NEW COUNT", required: false, aliases: ["New Count", "Newest Count"] },
    ],
  },
  crashes: {
    sheet: () => "Base_Data",
    fields: [
      { name: "Year", required: false, aliases: ["Crash Year", "Accident Year", "Yr"], looks: isYear },
      { name: "AccidentNumber", required: true, aliases: ["Accident Number", "Accident No", "Accident Num", "Report Number", "Case Number", "Crash Number", "Crash ID", "Incident Number"], looks: isAccident },
      { name: "AccidentDatetime", required: true, aliases: ["Accident Date", "Accident Date Time", "Crash Date", "Crash Date Time", "Date Time", "DateTime", "Date"], looks: isDateTime },
      { name: "From_At", required: true, aliases: ["From At", "At or From", "Location Type"], looks: isFromAt },
      { name: "Direction", required: false, aliases: ["Dir", "Direction From"], looks: isDirection },
      { name: "Distance", required: false, aliases: ["Distance (ft)", "Distance Ft", "Dist"] },
      { name: "HouseNumber", required: false, aliases: ["House Number", "House No", "Address Number"] },
      { name: "StreetPrefix", required: false, aliases: ["Street Prefix", "Street Pre", "Prefix"] },
      { name: "StreetName", required: true, aliases: ["Street Name", "Street", "Street Nm", "On Street", "Road"] },
      { name: "StreetType", required: false, aliases: ["Street Type", "Street Suffix Type", "Type"] },
      { name: "StreetSuffix", required: false, aliases: ["Street Suffix", "Suffix"] },
      { name: "XStreetPrefix", required: false, aliases: ["Cross Street Prefix", "X Street Prefix", "XStreet Prefix"] },
      { name: "XStreetName", required: true, aliases: ["Cross Street", "Cross Street Name", "X Street Name", "XStreet", "Intersecting Street", "At Street", "Cross St"] },
      { name: "XStreetType", required: false, aliases: ["Cross Street Type", "X Street Type", "XStreet Type"] },
      { name: "XStreetSuffix", required: false, aliases: ["Cross Street Suffix", "X Street Suffix", "XStreet Suffix"] },
      { name: "Lat", required: true, aliases: ["Latitude", "Y"], looks: isLat },
      { name: "Lon", required: true, aliases: ["Longitude", "Long", "Lng", "X"], looks: isLon },
      { name: "CauseCode", required: false, aliases: ["Cause Code", "Cause", "Contributing Factor Code"] },
    ],
  },
};

// ---- Reading: raw cells, never converted ---------------------------------

type Cell = XLSX.CellObject | undefined;
export type Table = {
  sheet: string;
  /** Rows above the header (titles), kept only for reading the year. */
  above: Cell[][];
  header: string[];
  /** Every row after the header up to the last non-empty one (blank rows kept). */
  rows: Cell[][];
};

const isCsv = (file: Picked) =>
  /\.(csv|txt)$/i.test(file.name) ||
  !(file.bytes[0] === 0x50 && file.bytes[1] === 0x4b) && !(file.bytes[0] === 0xd0 && file.bytes[1] === 0xcf);

/** Reads a workbook or CSV with no type conversion (CSV cells stay text). */
export function readBook(file: Picked) {
  if (isCsv(file)) {
    const text = new TextDecoder().decode(file.bytes).replace(/^﻿/, "");
    return XLSX.read(text, { type: "string", raw: true, cellDates: false });
  }
  return XLSX.read(file.bytes, {
    type: "array",
    cellDates: false,
    cellNF: true,
    cellText: true,
  });
}

/** A cell as text, the way the file shows it. */
export const shown = (c: Cell) =>
  c === undefined || c.v === undefined || c.v === null
    ? ""
    : c.w !== undefined && c.t !== "s"
      ? String(c.w)
      : String(c.v);
const blank = (c: Cell) => shown(c) === "";

function grid(ws: XLSX.WorkSheet): Cell[][] {
  if (!ws["!ref"]) return [];
  const r = XLSX.utils.decode_range(ws["!ref"]);
  const out: Cell[][] = [];
  for (let R = r.s.r; R <= r.e.r; R++) {
    const row: Cell[] = [];
    for (let C = r.s.c; C <= r.e.c; C++) row.push(ws[XLSX.utils.encode_cell({ r: R, c: C })]);
    out.push(row);
  }
  return out;
}

/** The header row: the first of the first 10 rows with 3+ text cells. */
function headerRow(cells: Cell[][]) {
  for (let i = 0; i < Math.min(10, cells.length); i++)
    if (cells[i].filter((c) => c?.t === "s" && String(c.v).trim()).length >= 3) return i;
  return -1;
}

export function tableOf(ws: XLSX.WorkSheet, sheet: string): Table | null {
  const cells = grid(ws);
  const at = headerRow(cells);
  if (at < 0) return null;
  let last = cells.length - 1;
  while (last > at && cells[last].every(blank)) last--;
  const width = cells[at].length;
  return {
    sheet,
    above: cells.slice(0, at),
    header: cells[at].map((c) => shown(c)),
    rows: cells.slice(at + 1, last + 1).map((r) => {
      const row = r.slice(0, width);
      while (row.length < width) row.push(undefined);
      return row;
    }),
  };
}

// ---- Matching columns ------------------------------------------------------

const fold = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Common abbreviations in headers ("street_nm", "acc_no", "lat_dd"). */
const expand = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) =>
      ({ NM: "NAME", NO: "NUMBER", NUM: "NUMBER", NBR: "NUMBER", DT: "DATE", TM: "TIME", ST: "STREET", STR: "STREET", XST: "XSTREET", CNT: "COUNT", VOL: "VOLUME", LOCID: "LOCID" })[w] ?? w,
    )
    .join("");
function distance(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

/** How well a header names a field: 1 exact, 0.9 abbreviated, 0.7 a small typo, 0 not at all. */
export function nameScore(header: string, field: Field) {
  const h = fold(header);
  if (!h) return 0;
  const names = [field.name, ...field.aliases];
  if (names.some((n) => fold(n) === h)) return 1;
  const e = expand(header);
  if (names.some((n) => expand(n) === e)) return 0.9;
  if (h.length >= 5 && names.some((n) => fold(n).length >= 5 && distance(fold(n), h) <= 2)) return 0.7;
  return 0;
}

export type Mapping = {
  kind: FileKind;
  /** For each accepted field, the source column index, or -1 ("Not in my file"). */
  columns: Record<string, number>;
  /** How each match was made, for the screen. */
  how: Record<string, "name" | "content" | "manual" | "none">;
};

const sample = (t: Table, col: number, n = 20) =>
  t.rows
    .map((r) => shown(r[col]))
    .filter((v) => v.trim())
    .slice(0, n);

/** Matches the accepted fields to the table's columns, by name then content. */
export function matchColumns(t: Table, kind: FileKind): Mapping {
  const fields = layouts[kind].fields;
  const pairs: { f: string; c: number; s: number }[] = [];
  fields.forEach((f) =>
    t.header.forEach((h, c) => {
      const s = nameScore(h, f);
      if (s) pairs.push({ f: f.name, c, s });
    }),
  );
  pairs.sort((a, b) => b.s - a.s || a.c - b.c);
  const columns: Record<string, number> = Object.fromEntries(fields.map((f) => [f.name, -1]));
  const how: Mapping["how"] = Object.fromEntries(fields.map((f) => [f.name, "none"]));
  const used = new Set<number>();
  for (const p of pairs)
    if (columns[p.f] < 0 && !used.has(p.c)) {
      columns[p.f] = p.c;
      how[p.f] = "name";
      used.add(p.c);
    }
  // Unclear headers: look at the values.
  for (const f of fields) {
    if (columns[f.name] >= 0 || !f.looks) continue;
    let best = -1;
    let bestShare = 0;
    t.header.forEach((_, c) => {
      if (used.has(c)) return;
      const vals = sample(t, c);
      if (vals.length < 2) return;
      const share = vals.filter(f.looks!).length / vals.length;
      if (share > bestShare) [best, bestShare] = [c, share];
    });
    if (best >= 0 && bestShare >= 0.8) {
      columns[f.name] = best;
      how[f.name] = "content";
      used.add(best);
    }
  }
  return { kind, columns, how };
}

/** Required fields with no column. */
export const missingRequired = (m: Mapping) =>
  layouts[m.kind].fields.filter((f) => f.required && m.columns[f.name] < 0).map((f) => f.name);

const score = (m: Mapping) =>
  layouts[m.kind].fields.reduce(
    (n, f) => n + (m.columns[f.name] >= 0 ? (f.required ? 2 : 1) : 0),
    0,
  );

export type Analysis = {
  file: Picked;
  table: Table;
  mapping: Mapping;
  /** The count year, when the file says it (sheet, title, a column, the name). */
  year?: number;
};

/**
 * Reads a file and works out what it is (the importer's own detection first,
 * then the best column match) and how its columns map. Throws when no sheet
 * looks like counts or crashes.
 */
export function analyzeFile(file: Picked): Analysis {
  const book = readBook(file);
  let best: Analysis | null = null;
  let bestScore = 0;
  for (const name of book.SheetNames) {
    const table = tableOf(book.Sheets[name], name);
    if (!table) continue;
    // The importer's detection (src/analysis/rawUpdate.ts) when the headers are familiar.
    const texts = [...table.above, table.header.map((h) => ({ t: "s", v: h }) as XLSX.CellObject), ...table.rows].map((r) =>
      r.map((c) => (c?.t === "n" ? c.v : shown(c))),
    );
    const detected = detectSheet(texts, name, file.name);
    const kinds: FileKind[] =
      detected.kind === "counts" || detected.kind === "crashes" ? [detected.kind] : ["crashes", "counts"];
    for (const kind of kinds) {
      const mapping = matchColumns(table, kind);
      const s = score(mapping) + (detected.kind === kind ? 100 : 0);
      if (s > bestScore) {
        bestScore = s;
        best = {
          file,
          table,
          mapping,
          year:
            kind === "counts"
              ? (detected.kind === "counts" ? detected.year : undefined) ??
                yearIn(name) ??
                table.above.flat().map((c) => yearIn(shown(c))).find((y) => y !== undefined) ??
                yearIn(file.name.replace(/\.[^.]+$/, ""))
              : undefined,
        };
      }
    }
  }
  const required = best ? layouts[best.mapping.kind].fields.filter((f) => f.required).length : 0;
  if (!best || bestScore < required)
    throw new Error(
      "This doesn’t look like a traffic count or crash file, so nothing was changed. Choose the City’s count workbook or police crash export (.xlsx, .xls or .csv).",
    );
  return best;
}

/** Three sample values from a column, for the mapping screen. */
export const samples = (t: Table, col: number) => (col < 0 ? [] : sample(t, col, 3));

// ---- Writing the accepted layout -------------------------------------------

export type Formatted = {
  name: string;
  bytes: Uint8Array;
  sheet: string;
  /** Accepted columns, then the file's extra columns under their own names. */
  header: string[];
  /** Output column → source column. */
  sources: number[];
  extras: string[];
};

const copyCell = (c: Cell): Cell => (c === undefined ? undefined : { ...c });

/** "counts 2027.csv" → "counts 2027_formatted.xlsx". */
export const outName = (name: string, tag: "formatted" | "cleaned") =>
  `${name.replace(/\.[^.]+$/, "")}_${tag}.xlsx`;

/**
 * The new file in the accepted layout: the accepted sheet name, the header
 * on row 1, the accepted columns in order (a column the file doesn't have
 * stays empty), then the file's other columns at the end under their own
 * names. Every cell is copied as it is.
 */
export function buildFormatted(a: Analysis, mapping: Mapping = a.mapping): Formatted {
  const fields = layouts[mapping.kind].fields;
  const used = new Set(Object.values(mapping.columns).filter((c) => c >= 0));
  const extraCols = a.table.header.map((_, c) => c).filter((c) => !used.has(c) && (a.table.header[c].trim() || a.table.rows.some((r) => !blank(r[c]))));
  const header = [...fields.map((f) => f.name), ...extraCols.map((c) => a.table.header[c])];
  const sources = [...fields.map((f) => mapping.columns[f.name]), ...extraCols];
  const ws: XLSX.WorkSheet = {};
  header.forEach((h, c) => {
    ws[XLSX.utils.encode_cell({ r: 0, c })] = { t: "s", v: h };
  });
  a.table.rows.forEach((row, r) =>
    sources.forEach((src, c) => {
      const cell = src >= 0 ? copyCell(row[src]) : undefined;
      if (cell) ws[XLSX.utils.encode_cell({ r: r + 1, c })] = cell;
    }),
  );
  ws["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: Math.max(a.table.rows.length, 1), c: header.length - 1 },
  });
  const sheet = layouts[mapping.kind].sheet(a.year);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, ws, sheet);
  const bytes = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
  return {
    name: outName(a.file.name, "formatted"),
    bytes,
    sheet,
    header,
    sources,
    extras: extraCols.map((c) => a.table.header[c]),
  };
}

// ---- The check: every value against the original ---------------------------

export type Difference = { row: number; column: string; before: string; after: string };
export type Check = { rows: number; columns: number; changed: Difference[] };

/** The comparable part of a cell: its type and value ("" for empty). */
const valueOf = (c: Cell) =>
  c === undefined || c.v === undefined || c.v === null || (c.t === "s" && c.v === "")
    ? ""
    : `${c.t}:${c.t === "n" ? String(c.v) : String(c.v)}`;

/**
 * Reads the new file back and compares every copied cell with the original,
 * cell by cell (type and exact value), plus the row count and order.
 */
export function checkFormatted(a: Analysis, out: Formatted): Check {
  const book = XLSX.read(out.bytes, { type: "array", cellDates: false, cellNF: true, cellText: true });
  const ws = book.Sheets[out.sheet];
  const changed: Difference[] = [];
  if (!ws) return { rows: 0, columns: 0, changed: [{ row: 0, column: "(sheet)", before: out.sheet, after: "missing" }] };
  const cells = grid(ws);
  const header = cells[0]?.map(shown) ?? [];
  out.header.forEach((h, c) => {
    if (header[c] !== h) changed.push({ row: 1, column: h, before: h, after: header[c] ?? "" });
  });
  const body = cells.slice(1);
  const rows = a.table.rows.length;
  if (body.length < rows && rows > 0)
    changed.push({ row: 0, column: "(rows)", before: String(rows), after: String(body.length) });
  let columns = 0;
  out.sources.forEach((src, c) => {
    if (src < 0) return;
    columns++;
    for (let r = 0; r < rows; r++) {
      const before = a.table.rows[r][src];
      const after = body[r]?.[c];
      if (valueOf(before) !== valueOf(after))
        changed.push({ row: r + 2, column: out.header[c], before: shown(before), after: shown(after) });
    }
  });
  // Nothing extra below the last row.
  for (let r = rows; r < body.length; r++)
    if (!body[r].every(blank)) changed.push({ row: r + 2, column: "(extra row)", before: "", after: body[r].map(shown).join(" | ") });
  return { rows, columns, changed };
}

/** "Checked: 101 rows × 12 columns, 0 values changed." */
export const checkLine = (c: Check) =>
  `Checked: ${c.rows.toLocaleString("en-US")} rows × ${c.columns} columns, ${c.changed.length.toLocaleString("en-US")} value${c.changed.length === 1 ? "" : "s"} changed.`;
