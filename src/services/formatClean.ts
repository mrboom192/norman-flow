// "Check for possible typos" after Fix file format: suggestions only.
// Street names that don't match the City's street list, stray spaces,
// inconsistent capitalization, impossible values (negative counts, dates
// outside the file's range, coordinates outside Norman), duplicate rows and
// blanks in required columns. Nothing changes unless the admin approves a
// suggestion; approved fixes go into a separate "_cleaned" file with a
// change log (row, column, original value, new value, reason). Rows are
// only removed when that is an approved suggestion. The "_formatted" file
// and the original stay exactly as they were. Pure TypeScript.
import * as XLSX from "xlsx";
import {
  type Formatted,
  type FileKind,
  layouts,
  outName,
  readBook,
  shown,
  tableOf,
  type Table,
} from "./formatFix";

export type SuggestionKind = "street" | "spaces" | "case" | "impossible" | "duplicate" | "blank";
export const kindLabels: Record<SuggestionKind, string> = {
  street: "Street names not on the City’s street list",
  spaces: "Stray spaces",
  case: "Inconsistent capitalization",
  impossible: "Impossible values",
  duplicate: "Duplicate rows",
  blank: "Blanks in required columns",
};

export type Suggestion = {
  id: string;
  kind: SuggestionKind;
  /** Row number in the formatted file (the header is row 1). */
  row: number;
  /** The column (or "(whole row)" for row removals). */
  column: string;
  from: string;
  /** The new value, or null to remove the row. */
  to: string | null;
  reason: string;
  /** Suggestions in one group can be approved together ("in all 12 rows"). */
  group: string;
};

const streetColumns: Record<FileKind, string[]> = {
  counts: ["ON_ROAD", "FROM", "TO"],
  crashes: ["StreetName", "XStreetName"],
};
const latCol = { counts: "LATITUDE", crashes: "Lat" };
const lonCol = { counts: "LONGITUDE", crashes: "Lon" };
/** Around Norman, generously. */
const norman = { lat: [34.95, 35.45], lon: [-97.7, -97.05] } as const;

const typeWords = new Set(
  "ST STREET AVE AVENUE AV RD ROAD DR DRIVE BLVD BOULEVARD LN LANE CT COURT PL PLACE PKWY PARKWAY WAY HWY HIGHWAY CIR CIRCLE TER TERRACE TRL TRAIL SH STATE N S E W NE NW SE SW NB SB EB WB AND OF THE".split(" "),
);
const words = (s: string) => s.toUpperCase().match(/[A-Z][A-Z']+/g) ?? [];
/** The street words the City uses (types, directions and numbers left out). */
export function streetWords(names: string[]) {
  const out = new Set<string>();
  for (const n of names) for (const w of words(n)) if (!typeWords.has(w)) out.add(w.replace(/'/g, ""));
  return out;
}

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

/** The known word a misspelled one is closest to (one clear winner), or null. */
function closest(word: string, known: Set<string>) {
  if (word.length < 4 || known.has(word)) return null;
  const limit = word.length >= 7 ? 2 : 1;
  let best: string | null = null;
  let bestD = limit + 1;
  let tie = false;
  for (const k of known) {
    if (Math.abs(k.length - word.length) > limit) continue;
    const d = distance(word, k);
    if (d < bestD) [best, bestD, tie] = [k, d, false];
    else if (d === bestD) tie = true;
  }
  return best && !tie ? best : null;
}

/** "Linsey St" with LINSEY → LINDSEY: "Lindsey St" (keeping the word's case style). */
function replaceWord(text: string, from: string, to: string) {
  return text.replace(/[A-Za-z][A-Za-z']+/g, (w) => {
    if (w.toUpperCase().replace(/'/g, "") !== from) return w;
    if (w === w.toUpperCase()) return to;
    if (w === w.toLowerCase()) return to.toLowerCase();
    return to[0] + to.slice(1).toLowerCase();
  });
}

/** The formatted file read back: its header and rows as text. */
export function formattedTable(out: Formatted): Table {
  const book = readBook({ name: out.name, bytes: out.bytes });
  return tableOf(book.Sheets[out.sheet], out.sheet)!;
}

const yearOf = (cell: XLSX.CellObject | undefined) => {
  if (!cell || cell.v === undefined || cell.v === "") return undefined;
  if (cell.t === "n" && typeof cell.v === "number" && cell.v > 20000 && cell.v < 80000)
    return XLSX.SSF.parse_date_code(cell.v)?.y;
  const m = shown(cell).match(/\b(19|20)\d\d\b/) ?? shown(cell).match(/\/(\d\d)\b/);
  if (!m) return undefined;
  return m[0].length === 4 ? Number(m[0]) : 2000 + Number(m[1]);
};

/**
 * Suggestions for the formatted file. `streets` is the City's street list
 * (segment roads and street names from the police crash reports).
 */
export function suggestFixes(out: Formatted, kind: FileKind, streets: string[]): Suggestion[] {
  const t = formattedTable(out);
  const col = (name: string) => t.header.indexOf(name);
  const known = streetWords(streets);
  const list: Suggestion[] = [];
  const add = (s: Omit<Suggestion, "id">) => list.push({ ...s, id: `${list.length}` });
  const rowNo = (i: number) => i + 2;

  // Streets, stray spaces, capitalization.
  for (const name of streetColumns[kind]) {
    const c = col(name);
    if (c < 0) continue;
    const variants = new Map<string, Map<string, number>>();
    t.rows.forEach((r) => {
      const v = shown(r[c]);
      if (!v.trim()) return;
      const key = v.trim().replace(/\s+/g, " ").toUpperCase();
      const m = variants.get(key) ?? new Map<string, number>();
      m.set(v.trim().replace(/\s+/g, " "), (m.get(v.trim().replace(/\s+/g, " ")) ?? 0) + 1);
      variants.set(key, m);
    });
    t.rows.forEach((r, i) => {
      const v = shown(r[c]);
      if (!v.trim()) return;
      const tidy = v.trim().replace(/\s+/g, " ");
      if (tidy !== v)
        add({ kind: "spaces", row: rowNo(i), column: name, from: v, to: tidy, reason: "Extra spaces", group: `spaces|${name}` });
      // Capitalization: the most common spelling of this name in the column.
      const forms = variants.get(tidy.toUpperCase())!;
      if (forms.size > 1) {
        const common = [...forms].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
        if (common !== tidy)
          add({ kind: "case", row: rowNo(i), column: name, from: v, to: common, reason: `Spelled “${common}” elsewhere in this column`, group: `case|${name}|${tidy}|${common}` });
      }
      // A word not on the City's street list, close to one that is.
      if (known.size)
        for (const w of words(tidy)) {
          if (typeWords.has(w)) continue;
          const fix = closest(w.replace(/'/g, ""), known);
          if (!fix) continue;
          const to = replaceWord(tidy, w.replace(/'/g, ""), fix);
          if (to !== tidy)
            add({ kind: "street", row: rowNo(i), column: name, from: v, to, reason: `“${w}” isn’t on the City’s street list; “${fix}” is`, group: `street|${name}|${tidy}|${to}` });
        }
    });
  }

  // Impossible values: negative counts, coordinates outside Norman, dates
  // outside the file's range. Suggest removing the row (flag only).
  const flag = (i: number, column: string, from: string, reason: string) =>
    add({ kind: "impossible", row: rowNo(i), column, from, to: null, reason, group: `impossible|${column}|${reason}` });
  if (kind === "counts")
    for (const name of ["LATEST_COUNT", "NEW COUNT"]) {
      const c = col(name);
      if (c < 0) continue;
      t.rows.forEach((r, i) => {
        const v = shown(r[c]);
        if ((r[c]?.t === "n" && Number(r[c]!.v) < 0) || /(^|\s)-\d[\d,]*\s*vpd/i.test(v) || /^-\d[\d,]*$/.test(v.trim()))
          flag(i, name, v, "Negative traffic count");
      });
    }
  for (const [name, [lo, hi]] of [[latCol[kind], norman.lat], [lonCol[kind], norman.lon]] as const) {
    const c = col(name);
    if (c < 0) continue;
    t.rows.forEach((r, i) => {
      const v = shown(r[c]).trim();
      if (!v) return;
      const n = Number(v);
      if (!Number.isFinite(n) || n < lo || n > hi) flag(i, name, v, "Coordinates outside Norman");
    });
  }
  const dateCol = col(kind === "counts" ? "LATEST_DATE" : "AccidentDatetime");
  if (dateCol >= 0) {
    const yearCol = kind === "crashes" ? col("Year") : -1;
    const years = t.rows.map((r) => yearOf(r[dateCol])).filter((y): y is number => y !== undefined).sort();
    const mid = years[Math.floor(years.length / 2)];
    const span = kind === "crashes" ? [years[Math.floor(years.length * 0.01)], years[Math.ceil(years.length * 0.99) - 1]] : [mid - 2, mid + 2];
    t.rows.forEach((r, i) => {
      const y = yearOf(r[dateCol]);
      if (y === undefined) return;
      const stated = yearCol >= 0 ? Number(shown(r[yearCol])) : NaN;
      if (kind === "crashes" && Number.isFinite(stated) && stated > 1900 && stated !== y)
        flag(i, "AccidentDatetime", shown(r[dateCol]), `Date is in ${y}, but Year says ${stated}`);
      else if (years.length >= 5 && (y < span[0] || y > span[1]))
        flag(i, t.header[dateCol], shown(r[dateCol]), "Date outside the file’s range");
    });
  }

  // Duplicate rows (every column the same): remove the later ones.
  const seen = new Map<string, number>();
  t.rows.forEach((r, i) => {
    const key = r.map(shown).join("\u0001");
    if (!key.replace(/\u0001/g, "").trim()) return;
    const first = seen.get(key);
    if (first === undefined) seen.set(key, i);
    else
      add({ kind: "duplicate", row: rowNo(i), column: "(whole row)", from: r.map(shown).filter(Boolean).join(" | "), to: null, reason: `Same as row ${rowNo(first)}`, group: "duplicate" });
  });

  // Blanks in required columns (flag; removing the row is up to the admin).
  for (const f of layouts[kind].fields.filter((x) => x.required)) {
    const c = col(f.name);
    if (c < 0) continue;
    t.rows.forEach((r, i) => {
      if (!shown(r[c]).trim() && r.some((x) => shown(x).trim()))
        add({ kind: "blank", row: rowNo(i), column: f.name, from: "", to: null, reason: `${f.name} is blank`, group: `blank|${f.name}` });
    });
  }
  return list;
}

/** A group's one-line description ("“Linsey St” → “Lindsey St” in all 12 rows"). */
export function groupLine(items: Suggestion[]) {
  const s = items[0];
  const rows = items.length === 1 ? `row ${s.row}` : `all ${items.length} rows`;
  if (s.to === null)
    return s.kind === "duplicate"
      ? `Remove ${items.length} duplicate row${items.length === 1 ? "" : "s"}`
      : `${s.reason} (${s.column}): remove ${rows === `row ${s.row}` ? rows : `${items.length} rows`}?`;
  if (s.kind === "spaces") return `Remove extra spaces in ${s.column}: ${rows}`;
  return `“${s.from.trim()}” → “${s.to}” in ${s.column}: ${rows}`;
}

export type LogEntry = { row: number; column: string; original: string; value: string; reason: string };
export type Cleaned = { name: string; bytes: Uint8Array; log: LogEntry[]; logCsv: string };

/**
 * The "_cleaned" file: the formatted file with only the approved fixes, plus
 * a "Change log" sheet listing every change. Row numbers are the formatted
 * file's.
 */
export function applyFixes(out: Formatted, approved: Suggestion[]): Cleaned {
  const book = XLSX.read(out.bytes, { type: "array", cellDates: false, cellNF: true, cellText: true });
  const ws = book.Sheets[out.sheet];
  const range = XLSX.utils.decode_range(ws["!ref"]!);
  const log: LogEntry[] = [];
  const remove = new Set<number>();
  // Changes first (in row order), then removals.
  for (const s of [...approved].sort((a, b) => a.row - b.row || a.column.localeCompare(b.column))) {
    if (s.to === null) {
      if (remove.has(s.row)) continue;
      remove.add(s.row);
      log.push({ row: s.row, column: "(whole row)", original: s.from, value: "(row removed)", reason: s.reason });
      continue;
    }
    const c = out.header.indexOf(s.column);
    const addr = XLSX.utils.encode_cell({ r: s.row - 1, c });
    const before = shown(ws[addr]);
    if (before !== s.from && before !== s.from.trim()) continue; // already changed by another fix
    ws[addr] = { t: "s", v: s.to };
    log.push({ row: s.row, column: s.column, original: before, value: s.to, reason: s.reason });
  }
  // Rebuild the sheet without removed rows (the order of the rest is kept).
  const cleaned: XLSX.WorkSheet = {};
  let to = 0;
  for (let r = range.s.r; r <= range.e.r; r++) {
    if (remove.has(r + 1)) continue;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell) cleaned[XLSX.utils.encode_cell({ r: to, c })] = cell;
    }
    to++;
  }
  cleaned["!ref"] = XLSX.utils.encode_range({ s: range.s, e: { r: Math.max(0, to - 1), c: range.e.c } });
  const header = ["Row", "Column", "Original value", "New value", "Reason"];
  const rows = log.map((l) => [l.row, l.column, l.original, l.value, l.reason]);
  const out2 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(out2, cleaned, out.sheet);
  XLSX.utils.book_append_sheet(out2, XLSX.utils.aoa_to_sheet([header, ...rows]), "Change log");
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return {
    name: outName(out.name.replace(/_formatted\.xlsx$/, ".xlsx"), "cleaned"),
    bytes: new Uint8Array(XLSX.write(out2, { type: "array", bookType: "xlsx" }) as ArrayBuffer),
    log,
    logCsv: `﻿${[header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`,
  };
}
