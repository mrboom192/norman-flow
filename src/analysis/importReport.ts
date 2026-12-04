// The import report: what happened to every row of an imported traffic count
// or crash file, with the row numbers from the admin's own file (header = the
// row it sits on in their sheet). Rows used, and the segment each went to;
// rows not used, grouped by reason. Built from the same matching that
// re-ranks (rawUpdate.ts), so the report and the rankings always agree.
// Pure TypeScript; the file itself is never changed.
import { type CleaningRecord, recordChoiceText } from "./cleaning";
import type { CountRow, CrashRow } from "./rawMatch";

export type Cell = string | number;
export type ReportTable = {
  /** Stable id for the reason ("used", "duplicate", …). */
  key: string;
  title: string;
  /** One line on what it means and what to fix. */
  note: string;
  columns: string[];
  rows: Cell[][];
};
export type ImportReportBody = {
  kind: "counts" | "crashes";
  sheet?: string;
  year?: number;
  /** Rows read from the file (blank rows aren't counted). */
  totalRows: number;
  used: ReportTable;
  /** Only the reasons that have rows, in a fixed order. */
  skipped: ReportTable[];
  /**
   * What the import cleaned and the admin's choice for each kind (Accept, or
   * Keep original with the rows kept). Older reports don't have it.
   */
  cleaning?: CleaningRecord;
};
export type ImportReport = ImportReportBody & {
  id: string;
  fileName: string;
  /** ISO time it was imported (or previewed). */
  importedAt: string;
  /** The admin's username, set by the server when saved. */
  importedBy?: string;
  /** "preview": not imported yet (only on this device). */
  status: "preview" | "imported";
};

export const rowColumn = "Row in your file";

// ---- Reasons ----------------------------------------------------------------
export const countReasons = {
  notMatched: {
    title: "Not matched to a segment",
    note: "No study road segment of the same name within 150 m (about 490 ft). Check the road name and the location.",
  },
  collector: {
    title: "Collector road",
    note: "Matched a collector road, which the City leaves out of the rankings.",
  },
  typo: {
    title: "Typo or no number",
    note: "The count cell has no usable daily volume (a typo, or no number). Fix the number and import again.",
  },
  oneDirection: {
    title: "Only one direction counted",
    note: "A two-way road with only one direction counted isn’t used (team rule).",
  },
  highway: {
    title: "State Highway 9",
    note: "State Highway 9 isn’t one of the City’s study roads.",
  },
  duplicate: {
    title: "Duplicate count",
    note: "Another row counted the same segment higher, and the highest count is used (City rule).",
  },
  noRoad: {
    title: "No road name",
    note: "The road (ON) cell is empty.",
  },
} as const;
export type CountReason = keyof typeof countReasons;

export const crashReasons = {
  duplicate: {
    title: "Duplicates skipped",
    note: "The same crash (same year, accident number and date) is in the file more than once. One record was kept.",
  },
  privateProperty: {
    title: "Parking lot / private property",
    note: "Crashes on private property (parking lots) are left out (City rule).",
  },
  outside: {
    title: "Outside Norman",
    note: "The location is outside Norman, so it isn’t on any study segment.",
  },
  location: {
    title: "Missing or invalid location",
    note: "No usable latitude and longitude, and the street and cross street couldn’t be found. Add the location and import again.",
  },
  notOnSegment: {
    title: "Not on a study segment",
    note: "More than 150 m (about 490 ft) from a study segment of the same street name, or the street isn’t a study road.",
  },
  alreadyLoaded: {
    title: "Already loaded",
    note: "This accident number is already in the data, so it isn’t counted twice.",
  },
  noNumber: {
    title: "No accident number",
    note: "Without an accident number the crash can’t be checked for duplicates.",
  },
} as const;
export type CrashReason = keyof typeof crashReasons;

// ---- Cells ------------------------------------------------------------------
/** An Excel date serial ("45678.5") as "2025-01-20 12:00"; other text as is. */
export function readableDate(v: string) {
  const t = v.trim();
  if (!/^\d{5}(\.\d+)?$/.test(t)) return t;
  const ms = Math.round((Number(t) - 25569) * 86400 * 1000);
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return t;
  const iso = d.toISOString();
  return Number(t) % 1 ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10);
}
const opt = (v: number | undefined) => (v === undefined ? "" : v);

const countBase = [rowColumn, "Count location (Loc ID)", "Road", "From", "To", "Volume", "Latitude", "Longitude"];
const countCells = (r: CountRow): Cell[] => [
  r.row,
  r.locId,
  r.on,
  r.from,
  r.to,
  r.latest ?? r.texts.join(" / "),
  opt(r.lat),
  opt(r.lon),
];
const crashBase = [rowColumn, "Accident number", "Date", "Street", "Cross street", "At / From", "Distance (ft)", "Direction", "Latitude", "Longitude"];
const crashCells = (r: CrashRow): Cell[] => [
  r.row,
  r.accident,
  readableDate(r.datetime),
  r.street,
  r.crossStreet,
  r.fromAt,
  opt(r.distance),
  r.direction,
  opt(r.lat),
  opt(r.lon),
];

export type CountOutcome =
  | { use: true; segments: { id: string; volume: number }[] }
  | { use: false; reason: CountReason; segment?: string; detail?: string };
export type CrashOutcome =
  | { use: true; segments: string[] }
  | { use: false; reason: CrashReason; segment?: string; detail?: string };

/** "12th Ave NE/SE · Alameda St → Robinson St" for a segment key. */
type Label = (id: string) => string;

function table(key: string, title: string, note: string, columns: string[], rows: Cell[][]): ReportTable {
  return { key, title, note, columns, rows: rows.sort((a, b) => Number(a[0]) - Number(b[0])) };
}

export function countReportBody(
  rows: CountRow[],
  outcome: (r: CountRow) => CountOutcome,
  label: Label,
  meta: { year?: number; sheet?: string; history?: boolean },
): ImportReportBody {
  const used: Cell[][] = [];
  const skipped = new Map<CountReason, Cell[][]>();
  for (const r of rows) {
    const o = outcome(r);
    if (o.use)
      for (const s of o.segments) used.push([...countCells(r), label(s.id), s.id, s.volume]);
    else
      skipped.set(o.reason, [
        ...(skipped.get(o.reason) ?? []),
        [...countCells(r), o.segment ? label(o.segment) : "", o.segment ?? "", o.detail ?? ""],
      ]);
  }
  return {
    kind: "counts",
    sheet: meta.sheet,
    year: meta.year,
    totalRows: rows.length,
    used: table(
      "used",
      "Used",
      meta.history
        ? "Matched to a segment. Kept as history only (Year by year and road pages); the rankings don’t change."
        : "Matched to a segment and used as that segment’s count for this year. A row on a ward border can match two segments.",
      [...countBase, "Segment", "Segment key", "Volume used"],
      used,
    ),
    skipped: (Object.keys(countReasons) as CountReason[])
      .filter((k) => skipped.has(k))
      .map((k) =>
        table(k, countReasons[k].title, countReasons[k].note, [...countBase, "Segment", "Segment key", "Detail"], skipped.get(k)!),
      ),
  };
}

export function crashReportBody(
  rows: CrashRow[],
  outcome: (r: CrashRow) => CrashOutcome,
  label: Label,
  meta: { sheet?: string },
): ImportReportBody {
  const used: Cell[][] = [];
  const skipped = new Map<CrashReason, Cell[][]>();
  for (const r of rows) {
    const o = outcome(r);
    if (o.use)
      used.push([...crashCells(r), o.segments.map(label).join("; "), o.segments.join("; ")]);
    else
      skipped.set(o.reason, [
        ...(skipped.get(o.reason) ?? []),
        [...crashCells(r), o.segment ? label(o.segment) : "", o.segment ?? "", o.detail ?? ""],
      ]);
  }
  return {
    kind: "crashes",
    sheet: meta.sheet,
    totalRows: rows.length,
    used: table(
      "used",
      "Used",
      "Placed on a study segment and counted. An intersection crash can count for two segments (the street and the cross street).",
      [...crashBase, "Segment", "Segment key"],
      used,
    ),
    skipped: (Object.keys(crashReasons) as CrashReason[])
      .filter((k) => skipped.has(k))
      .map((k) =>
        table(k, crashReasons[k].title, crashReasons[k].note, [...crashBase, "Segment", "Segment key", "Detail"], skipped.get(k)!),
      ),
  };
}

// ---- Summary ----------------------------------------------------------------
/** Rows used (each once, even when it matched two segments). */
export const usedRows = (r: ImportReportBody) => new Set(r.used.rows.map((x) => x[0])).size;
export const skippedRows = (r: ImportReportBody) => r.skipped.reduce((n, g) => n + g.rows.length, 0);

export type ReportSummary = { rows: number; used: number; skipped: number; groups: { title: string; rows: number }[] };
export const reportSummary = (r: ImportReportBody): ReportSummary => ({
  rows: r.totalRows,
  used: usedRows(r),
  skipped: skippedRows(r),
  groups: r.skipped.map((g) => ({ title: g.title, rows: g.rows.length })),
});

const n = (x: number) => x.toLocaleString("en-US");
/** "4,802 of 25,728 rows used · 20,926 not used". */
export const summaryLine = (s: ReportSummary) =>
  `${n(s.used)} of ${n(s.rows)} rows used · ${n(s.skipped)} not used`;

// ---- Files ------------------------------------------------------------------
/** A sheet name Excel accepts: 31 characters, no []:*?/\ and unique. */
export function sheetName(title: string, taken: Set<string>) {
  const base = title.replace(/[[\]:*?/\\]/g, "-").slice(0, 31);
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base.slice(0, 27)} (${i})`;
  taken.add(name.toLowerCase());
  return name;
}

/** "ACOG FY27.xlsx" → "ACOG FY27 - import report". */
export const reportFileBase = (r: Pick<ImportReport, "fileName">) =>
  `${r.fileName.replace(/\.[^.]+$/, "")} - import report`;

/** The rows of the Summary sheet. */
export function summaryRows(r: ImportReport): Cell[][] {
  const s = reportSummary(r);
  return [
    ["Norman Flow import report"],
    ["File", r.fileName],
    ...(r.sheet ? [["Sheet", r.sheet]] : []),
    ...(r.year ? [["Count year", `FY${r.year}`]] : []),
    ["Kind", r.kind === "counts" ? "Traffic counts" : "Crash reports"],
    [r.status === "preview" ? "Previewed" : "Imported", r.importedAt],
    ["Imported by", r.importedBy ?? (r.status === "preview" ? "Not imported yet" : "")],
    [],
    ["Rows read", s.rows],
    ["Used", s.used],
    ["Not used", s.skipped],
    ...r.skipped.map((g) => [`  ${g.title}`, g.rows.length]),
    ...(r.cleaning?.kinds.length
      ? [[], ["What the import cleaned", "Your choice"], ...r.cleaning.kinds.map((k) => [k.line, recordChoiceText(k)])]
      : []),
    [],
    ["Row numbers are the rows in your file (the header row counts). Your file wasn’t changed."],
  ];
}

const csvCell = (v: Cell | undefined) => {
  const s = String(v ?? "");
  // Text that would run as a formula in Excel gets a leading '.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/**
 * One CSV: every row with its reason first ("Used" for rows used), the same
 * columns as the sheets, and one Detail column (the volume used, or why).
 */
export function reportCsv(r: ImportReport) {
  const base = r.kind === "counts" ? countBase : crashBase;
  const head = ["Reason", ...base, "Segment", "Segment key", "Detail"];
  const lines = [head.map(csvCell).join(",")];
  for (const row of r.used.rows) {
    const extra = row.slice(base.length + 2);
    const detail = r.kind === "counts" && extra.length ? `Volume used: ${extra[0]}` : "";
    lines.push(["Used", ...row.slice(0, base.length + 2), detail].map(csvCell).join(","));
  }
  for (const g of r.skipped)
    for (const row of g.rows) lines.push([g.title, ...row].map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
