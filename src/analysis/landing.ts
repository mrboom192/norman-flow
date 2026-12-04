// The /landing page's 24 ranked lists (8 wards × V/C, collisions, combined)
// and its "Try your own numbers" edits. Pure TypeScript. Ranking uses the
// app's own `rankSegments` (shared ties, V/C = highest count ÷ LOS E
// capacity, combined = V/C rank + collision rank); nothing here ranks on
// its own. Edits never touch the app's data.
import data from "../../assets/data/derived/landing-segments.json";
import { dataYearsText } from "./dataYears";
import { displayRoad } from "./roads";
import { rankSegments } from "./rankings";
import { facilityKey } from "./capacity";
import { changeText, oneWayKey, typeCapacity, typeLabel } from "./roadChanges";
import capacityTable from "../config/capacity.json";
import type { AppliedRoadChange, CapacityLevel, RoadChange, RankKind, SegmentResult } from "./types";

export type LandingSegment = {
  id: string;
  road: string;
  from: string;
  to: string;
  wards: number[];
  miles?: number;
  volume?: number;
  capacity?: number;
  /** The City's V/C (full precision), kept while volume and capacity are unchanged. */
  vc?: number;
  collisions?: number;
  facility?: string;
  /** Lane text for segments without a count yet. */
  lanes?: string;
  /** An official road change (or a what-if), with the original type. */
  roadChange?: AppliedRoadChange;
};
export type EditField = "volume" | "capacity" | "collisions";
export type Values = Partial<Record<EditField, number>>;
/** Edited values by segment id. */
export type Overrides = Record<string, Values>;
export type LandingRow = SegmentResult & { miles?: number };
export type WardLists = Record<RankKind, LandingRow[]>;
export type AllLists = Record<number, WardLists>;

export const landingData = data as {
  dataDate: string;
  segments: LandingSegment[];
};
export const citySegments = landingData.segments;
export const wardNumbers = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const listKinds: RankKind[] = ["vc", "collisions", "combined"];

export const listTitles: Record<RankKind, string> = {
  vc: "Traffic volume: V/C ratio (highest first)",
  collisions: "Collisions (most first)",
  combined: "Combined: V/C rank + collision rank (lowest score first)",
};
export const listLabels: Record<RankKind, string> = {
  vc: "Traffic volume (V/C)",
  collisions: "Collisions",
  combined: "Combined",
};

/** Limits for typed values: no negatives, no blanks, sensible maximums. */
export const limits: Record<EditField, { min: number; max: number; label: string }> = {
  volume: { min: 0, max: 300_000, label: "Daily volume" },
  capacity: { min: 1_000, max: 300_000, label: "LOS E capacity" },
  collisions: { min: 0, max: 50_000, label: "Collisions" },
};

/** Checks one typed value. Returns the number, or a plain error message. */
export function checkValue(
  field: EditField,
  raw: string,
): { value: number } | { error: string } {
  const { min, max, label } = limits[field];
  const text = raw.replace(/[,\s]/g, "");
  if (!text) return { error: `${label} can’t be blank.` };
  if (!/^-?\d+(\.\d+)?$/.test(text)) return { error: `${label} must be a number.` };
  const value = Number(text);
  if (value < 0) return { error: `${label} can’t be negative.` };
  if (!Number.isInteger(value)) return { error: `${label} must be a whole number.` };
  if (value < min) return { error: `${label} must be at least ${min.toLocaleString("en-US")}.` };
  if (value > max) return { error: `${label} can’t be more than ${max.toLocaleString("en-US")}.` };
  return { value };
}

/** The segments with edits applied. V/C is recalculated only where edited. */
export function applyOverrides(
  base: LandingSegment[],
  overrides: Overrides,
): LandingSegment[] {
  return base.map((s) => {
    const o = overrides[s.id];
    if (!o) return s;
    const next = { ...s, ...o };
    const changedVc = o.volume !== undefined || o.capacity !== undefined;
    next.vc =
      changedVc && next.volume !== undefined && next.capacity
        ? next.volume / next.capacity
        : changedVc
          ? undefined
          : s.vc;
    return next;
  });
}

/** The app's segment shape, for `rankSegments`. */
function asResult(s: LandingSegment): LandingRow {
  return {
    id: s.id,
    road: s.road,
    from: s.from,
    to: s.to,
    wards: s.wards,
    miles: s.miles,
    lengthMi: s.miles ?? 0,
    maxVolume: s.volume,
    capacity: s.capacity,
    facility: s.facility,
    vc:
      s.vc ??
      (s.volume !== undefined && s.capacity ? s.volume / s.capacity : undefined),
    collisions: s.collisions ?? null,
    roadChange: s.roadChange,
    rankable: true,
    flags: [],
  } as unknown as LandingRow;
}

/** All 24 lists: each ward ranked on its own, with the app's ranking rules. */
export function rankAll(segments: LandingSegment[], weight = 50): AllLists {
  const rows = segments.map(asResult);
  const out: AllLists = {};
  for (const ward of wardNumbers)
    out[ward] = rankSegments(rows.filter((r) => r.wards.includes(ward)), weight) as WardLists;
  return out;
}

const table = capacityTable as Record<string, { c?: number; e: number }>;
/**
 * The capacity level (LOS C what-if) and road changes (official ones from
 * the City) applied to the landing segments, the same way the app does it.
 * V/C is recalculated only where the capacity changed.
 */
export function applyCapacityWhatIf(
  segments: LandingSegment[],
  level: CapacityLevel,
  changes: Record<string, RoadChange & { official?: boolean }>,
): LandingSegment[] {
  if (level === "e" && !Object.keys(changes).length) return segments;
  return segments.map((s) => {
    if (!s.capacity) return s;
    const key = s.facility ? facilityKey(s.facility) : undefined;
    let own = s.capacity;
    if (level === "c" && key && table[key]?.c !== undefined)
      own = Math.round((table[key].c! * s.capacity) / table[key].e);
    const change = changes[s.id];
    let capacity = own;
    let roadChange: AppliedRoadChange | undefined;
    if (change) {
      const lanes = change.type === oneWayKey ? Math.max(1, change.lanes ?? 1) : undefined;
      const next = typeCapacity(change.type, level, lanes);
      if (next.capacity) {
        capacity = next.capacity;
        const perLane = key === oneWayKey ? Math.round(s.capacity / table[oneWayKey].e) : undefined;
        roadChange = {
          ...change,
          lanes,
          official: change.official ?? true,
          originalType: key ? typeLabel(key, perLane) : s.facility,
          originalCapacity: own,
        };
      }
    }
    if (capacity === s.capacity && !roadChange) return s;
    return {
      ...s,
      capacity,
      facility: roadChange ? typeLabel(change!.type, roadChange.lanes) : s.facility,
      vc: s.volume !== undefined ? s.volume / capacity : undefined,
      roadChange,
    };
  });
}

export const rankField = {
  vc: "vcRank",
  collisions: "collisionRank",
  combined: "combinedRank",
} as const;

/**
 * How far each segment moved from the City's ranks, by ward and list:
 * positive = up (a better rank), negative = down, "new" = newly ranked.
 */
export function rankMoves(city: AllLists, now: AllLists) {
  const moves: Record<string, number | "new"> = {};
  for (const ward of wardNumbers)
    for (const kind of listKinds) {
      const before = new Map(city[ward][kind].map((r) => [r.id, r[rankField[kind]]]));
      for (const r of now[ward][kind]) {
        const was = before.get(r.id);
        const rank = r[rankField[kind]];
        const key = `${ward}|${kind}|${r.id}`;
        if (was === undefined) moves[key] = "new";
        else if (rank !== undefined && rank !== was) moves[key] = was - rank;
      }
    }
  return moves;
}

/** Ranks shared by two or more rows in a list. */
export function tiedIn(rows: LandingRow[], kind: RankKind) {
  const seen = new Map<number, number>();
  for (const r of rows) {
    const rank = r[rankField[kind]];
    if (rank !== undefined) seen.set(rank, (seen.get(rank) ?? 0) + 1);
  }
  return new Set([...seen].filter(([, n]) => n > 1).map(([rank]) => rank));
}

export type SortKey =
  | "rank"
  | "road"
  | "segment"
  | "vc"
  | "volume"
  | "capacity"
  | "miles"
  | "collisions"
  | "vcRank"
  | "collisionRank"
  | "score";
export const segmentText = (r: { from?: string; to?: string }) =>
  `${displayRoad(r.from ?? "")} → ${displayRoad(r.to ?? "")}`;
const sortValue = (r: LandingRow, key: SortKey, kind: RankKind) => {
  switch (key) {
    case "rank":
      return r[rankField[kind]];
    case "road":
      return displayRoad(r.road);
    case "segment":
      return segmentText(r);
    case "vc":
      return r.vc;
    case "volume":
      return r.maxVolume;
    case "capacity":
      return r.capacity;
    case "miles":
      return r.miles;
    case "collisions":
      return r.collisions ?? undefined;
    case "vcRank":
      return r.vcRank;
    case "collisionRank":
      return r.collisionRank;
    case "score":
      return r.combinedScore;
  }
};
/** A list sorted by a column (rank order keeps the ranking's own order). */
export function sortRows(
  rows: LandingRow[],
  kind: RankKind,
  key: SortKey,
  ascending: boolean,
) {
  if (key === "rank" && ascending) return rows;
  const sign = ascending ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = sortValue(a, key, kind);
    const y = sortValue(b, key, kind);
    if (x === undefined) return y === undefined ? 0 : 1;
    if (y === undefined) return -1;
    return typeof x === "string"
      ? sign * x.localeCompare(String(y))
      : sign * (x - (y as number));
  });
}

// ---- CSV template ----------------------------------------------------------

export const templateHeaders = [
  "Ward",
  "Road",
  "From",
  "To",
  "Daily volume",
  "Capacity",
  "Collisions",
] as const;

const quote = (v: unknown) => {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: unknown[][]) =>
  rows.map((r) => r.map(quote).join(",")).join("\r\n") + "\r\n";

/** The template, filled with every segment in every ward and its current values. */
export function templateCsv(segments: LandingSegment[]) {
  const rows: unknown[][] = [[...templateHeaders]];
  for (const ward of wardNumbers)
    for (const s of segments.filter((x) => x.wards.includes(ward)))
      rows.push([
        ward,
        displayRoad(s.road),
        displayRoad(s.from),
        displayRoad(s.to),
        s.volume ?? "",
        s.capacity ?? "",
        s.collisions ?? "",
      ]);
  return toCsv(rows);
}

/** A small CSV reader (quoted fields, commas and new lines inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const key = (s: string) =>
  displayRoad(s).toUpperCase().replace(/[^A-Z0-9/]+/g, " ").trim();

/**
 * Reads an uploaded template. Blank cells leave a value as it is. Returns the
 * changes, and one plain message per row it couldn't use.
 */
export function readTemplate(text: string, segments: LandingSegment[]) {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  const errors: string[] = [];
  const changes: Overrides = {};
  if (!rows.length) return { changes, errors: ["The file is empty."], count: 0 };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name.toLowerCase());
  const missing = templateHeaders.filter((h) => col(h) < 0);
  if (missing.length)
    return {
      changes,
      errors: [`Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. Use the template’s headers.`],
      count: 0,
    };
  const byName = new Map<string, LandingSegment[]>();
  for (const s of segments) {
    const k = `${key(s.road)}|${key(s.from)}|${key(s.to)}`;
    byName.set(k, [...(byName.get(k) ?? []), s]);
  }
  const fields: [EditField, string][] = [
    ["volume", "Daily volume"],
    ["capacity", "Capacity"],
    ["collisions", "Collisions"],
  ];
  let count = 0;
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const cell = (name: string) => (r[col(name)] ?? "").trim();
    const found = byName.get(`${key(cell("Road"))}|${key(cell("From"))}|${key(cell("To"))}`);
    if (!found?.length) {
      errors.push(`Row ${line}: no segment ${cell("Road")} (${cell("From")} → ${cell("To")}).`);
      return;
    }
    const ward = Number(cell("Ward"));
    const segment = found.find((s) => s.wards.includes(ward));
    if (!segment) {
      errors.push(`Row ${line}: ${cell("Road")} isn’t in Ward ${cell("Ward") || "(blank)"}.`);
      return;
    }
    const values: Values = {};
    for (const [field, name] of fields) {
      const raw = cell(name);
      if (!raw) continue;
      const checked = checkValue(field, raw);
      if ("error" in checked) {
        errors.push(`Row ${line}: ${checked.error}`);
        return;
      }
      if (checked.value !== segment[field]) values[field] = checked.value;
    }
    if (Object.keys(values).length) {
      changes[segment.id] = { ...changes[segment.id], ...values };
      count++;
    }
  });
  return { changes, errors, count };
}

// ---- Downloads -------------------------------------------------------------

export const editedNote = "Edited version: not City data";
/** The note on exports cut to a Top X ("Top 10 in each list. Includes ties."). */
export const topNote = (n: number | undefined) =>
  n ? `Top ${n} in each list. Includes ties.` : undefined;
/** The data line under each ward title ("City of Norman FY26 traffic counts …", or the official version). */
export const defaultDataLine = `City of Norman · ${dataYearsText()}`;
export const listSummary = (lists: WardLists, dataLine = defaultDataLine) =>
  `${lists.vc.length} ranked segments · ${dataLine} · ties share a rank`;

/** One ward's sheet, laid out like the City's workbook (three lists stacked). */
export function wardSheetRows(
  ward: number,
  lists: WardLists,
  edited: boolean,
  note?: string,
  dataLine?: string,
) {
  const rows: unknown[][] = [];
  if (edited) rows.push([editedNote]);
  if (note) rows.push([note]);
  // A "Road change" column only when a road in the ward has one.
  const changed = listKinds.some((k) => lists[k].some((r) => r.roadChange));
  const ch = (r: LandingRow) => (changed ? [changeText(r)] : []);
  const head = changed ? ["Road change"] : [];
  rows.push([`Ward ${ward}: Ranked Lists`], [listSummary(lists, dataLine)], []);
  rows.push(["1. " + listTitles.vc]);
  rows.push(["Rank", "Road", "Segment (from → to)", "V/C", "Daily volume", "LOS E capacity", "Miles", ...head]);
  for (const r of lists.vc)
    rows.push([r.vcRank, displayRoad(r.road), segmentText(r), r.vc, r.maxVolume, r.capacity, r.miles, ...ch(r)]);
  rows.push([], [], ["2. " + listTitles.collisions]);
  rows.push(["Rank", "Road", "Segment (from → to)", "Collisions", "Miles", ...head]);
  for (const r of lists.collisions)
    rows.push([r.collisionRank, displayRoad(r.road), segmentText(r), r.collisions, r.miles, ...ch(r)]);
  rows.push([], [], ["3. " + listTitles.combined]);
  rows.push(["Rank", "Road", "Segment (from → to)", "V/C rank", "Collision rank", "Combined score", ...head]);
  for (const r of lists.combined)
    rows.push([r.combinedRank, displayRoad(r.road), segmentText(r), r.vcRank, r.collisionRank, r.combinedScore, ...ch(r)]);
  return rows;
}

/** All 24 lists as one CSV (one row per ward, list and segment). */
export function listsCsv(lists: AllLists, edited: boolean, note?: string) {
  const rows: unknown[][] = [];
  if (edited) rows.push([editedNote]);
  if (note) rows.push([note]);
  const changed = wardNumbers.some((w) => listKinds.some((k) => lists[w][k].some((r) => r.roadChange)));
  rows.push([
    "Ward", "List", "Rank", "Road", "Segment (from → to)", "V/C", "Daily volume",
    "LOS E capacity", "Miles", "Collisions", "V/C rank", "Collision rank", "Combined score",
    ...(changed ? ["Road change"] : []),
  ]);
  for (const ward of wardNumbers)
    for (const kind of listKinds)
      for (const r of lists[ward][kind])
        rows.push([
          ward, listLabels[kind], r[rankField[kind]], displayRoad(r.road), segmentText(r),
          r.vc, r.maxVolume, r.capacity, r.miles, r.collisions,
          kind === "combined" ? r.vcRank : "", kind === "combined" ? r.collisionRank : "",
          kind === "combined" ? r.combinedScore : "",
          ...(changed ? [changeText(r)] : []),
        ]);
  return toCsv(rows);
}

/** The workbook: one sheet per ward. Takes SheetJS so it can be loaded lazily. */
export function listsWorkbook(
  XLSX: typeof import("xlsx"),
  lists: AllLists,
  edited: boolean,
  note?: string,
  dataLine?: string,
) {
  const book = XLSX.utils.book_new();
  for (const ward of wardNumbers) {
    const sheet = XLSX.utils.aoa_to_sheet(wardSheetRows(ward, lists[ward], edited, note, dataLine));
    sheet["!cols"] = [{ wch: 6 }, { wch: 22 }, { wch: 40 }, { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(book, sheet, `Ward ${ward}`);
  }
  return book;
}

/**
 * The top `n` of a ranked list, with every row tied at the cutoff (Top 10
 * shows 11 rows when two roads share #10). `undefined` = all rows.
 */
export function topRows(rows: LandingRow[], kind: RankKind, n: number | undefined) {
  if (!n || n >= rows.length) return rows;
  const cutoff = rows[n - 1][rankField[kind]];
  if (cutoff === undefined) return rows.slice(0, n);
  return rows.filter((r) => (r[rankField[kind]] ?? Infinity) <= cutoff);
}

/** Every list cut to the top `n` (ties included), for the page and its exports. */
export function topLists(lists: AllLists, n: number | undefined): AllLists {
  if (!n) return lists;
  return Object.fromEntries(
    wardNumbers.map((w) => [
      w,
      Object.fromEntries(listKinds.map((k) => [k, topRows(lists[w][k], k, n)])) as WardLists,
    ]),
  );
}
