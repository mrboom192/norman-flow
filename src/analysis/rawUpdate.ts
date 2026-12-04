// New raw data, whatever the file is called: a year of traffic counts or a
// crash export, recognized by its columns and values (never its name),
// matched with the team's exact rules (rawMatch.ts), then applied on top of
// the current rankings and re-ranked with the app's ranking code (the same
// ranks as the Excel tool). Pure TypeScript.
import capacityTable from "../config/capacity.json";
import {
  type CountRow,
  type CrashRow,
  countUsable,
  matchCounts,
  placeCrashes,
  type CrashAssign,
} from "./rawMatch";
import {
  change,
  type CleanChange,
  type CleanChoices,
  type CleanKind,
  cleaningRecord,
  keeper,
} from "./cleaning";
import { displayRoad } from "./roads";
import { roadLabel } from "./chatRoads";
import {
  type CountOutcome,
  type CountReason,
  type CrashOutcome,
  countReportBody,
  crashReportBody,
  type ImportReportBody,
  readableDate,
} from "./importReport";

import { newCountSource } from "./prepared";
import { rankSegments } from "./rankings";
import type { CrashPoint, Inputs, Segment, SegmentResult, SegmentSummary } from "./types";

/** "Keep original" for a change (kind and row in the file). */
type Keep = (kind: CleanKind, row: number) => boolean;

// ---- Column names (the Excel tool's Settings sheet, plus common spellings) --
const fold = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const countColumns = {
  id: ["LOC ID", "LOCAL_ID", "LOCATION ID", "STATION", "STATION ID", "SITE ID", "COUNT ID", "ID"],
  on: ["ON", "ON_ROAD", "ROAD", "STREET", "ON STREET", "ROUTE", "LOCATION"],
  from: ["FROM", "FROM STREET", "FROM_ROAD", "BEGIN"],
  to: ["TO", "TO STREET", "TO_ROAD", "END"],
  lat: ["LATITUDE", "LAT", "Y"],
  lon: ["LONGITUDE", "LON", "LONG", "LNG", "X"],
  volume: ["LATEST", "LATEST_COUNT", "AADT", "ADT", "DAILY VOLUME", "VOLUME", "TRAFFIC_VOLUME", "TOTAL VOLUME", "24 HR COUNT", "24HR COUNT", "COUNT", "NEW COUNT", "VPD"],
  year: ["YEAR", "COUNT YEAR", "FISCAL YEAR", "FY"],
  roadClass: ["FUNCTIONAL CLASS", "FUNCTIONAL_CLASS", "FUNC CLASS", "ROAD CLASS"],
};
const crashColumns = {
  accident: ["AccidentNumber", "Accident Number", "Accident No", "Report Number", "ReportNumber", "Case Number", "CaseNumber", "Crash Number", "Crash ID", "Incident Number"],
  year: ["Year", "Crash Year", "Accident Year"],
  datetime: ["AccidentDatetime", "Accident Date", "Crash Date", "Date", "Crash Date Time", "Date Time", "DateTime"],
  fromAt: ["From_At", "From At", "FromAt", "At or From", "Location Type"],
  direction: ["Direction", "Dir", "Direction From"],
  distance: ["Distance", "Distance (ft)", "Distance Ft", "Dist"],
  street: ["StreetName", "Street Name", "Street", "On Street", "Road"],
  cross: ["XStreetName", "Cross Street", "CrossStreet", "Intersecting Street", "At Street", "XStreet"],
  lat: ["Lat", "Latitude", "Y"],
  lon: ["Lon", "Longitude", "Long", "X"],
};

/** The column for a field: the first alias found (case, spaces and punctuation ignored). */
function finder(header: unknown[]) {
  const h = header.map(fold);
  return (names: string[]) => {
    for (const n of names) {
      const i = h.indexOf(fold(n));
      if (i >= 0) return i;
    }
    return -1;
  };
}

/** A header row: the first of the first 20 rows with 3+ text cells. */
function headerAt(rows: unknown[][]) {
  for (let i = 0; i < Math.min(20, rows.length); i++)
    if (rows[i].filter((c) => typeof c === "string" && c.trim()).length >= 3) return i;
  return -1;
}

export type RawDetection =
  | { kind: "counts"; rows: CountRow[]; year?: number; yearFrom?: string; sheet: string }
  | { kind: "crashes"; rows: CrashRow[]; sheet: string }
  | { kind: "none"; reason: string; trafficLike: boolean };

const num = (v: unknown) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string" && /^-?\d[\d,]*(\.\d+)?$/.test(v.trim())) return Number(v.replace(/,/g, ""));
  return undefined;
};

/** "FY27", "FY 2027", "2027", "fiscal year 2027" → 2027. */
export function yearIn(text: unknown) {
  const s = String(text ?? "");
  const full = s.match(/\b(?:FY\s*|fiscal year\s*)?(20\d\d)\b/i);
  if (full) return Number(full[1]);
  const short = s.match(/\bFY\s*(\d\d)\b/i);
  if (short) return 2000 + Number(short[1]);
  return undefined;
}

/**
 * What a sheet holds, from its columns and values:
 * - counts: a road / location / ID column plus a daily volume (or cells
 *   with "vpd" counts);
 * - crashes: an accident or report number, a date or year, and a street,
 *   cross street, distance, direction or latitude/longitude.
 */
export function detectSheet(
  rows: unknown[][],
  sheet: string,
  fileName: string,
  /**
   * The sheet row of rows[0] (1 unless the sheet's data starts lower). With
   * blank rows kept in `rows`, every row number is the row in the file.
   */
  firstRow = 1,
): RawDetection {
  const at = headerAt(rows);
  if (at < 0) return { kind: "none", reason: "No column headings found.", trafficLike: false };
  const header = rows[at];
  const col = finder(header);
  // Blank rows are skipped but still counted, so `row` is the row in the file.
  const numbered = rows
    .slice(at + 1)
    .map((r, i) => ({ r, n: firstRow + at + 1 + i }))
    .filter(({ r }) => r.some((c) => String(c ?? "").trim()));
  const body = numbered.map(({ r }) => r);
  const rowNo = (i: number) => numbered[i].n;
  // Crashes first: their number columns aren't volumes.
  const c = Object.fromEntries(
    Object.entries(crashColumns).map(([k, v]) => [k, col(v)]),
  ) as Record<keyof typeof crashColumns, number>;
  const crashLocation =
    c.street >= 0 || c.cross >= 0 || c.distance >= 0 || c.direction >= 0 || (c.lat >= 0 && c.lon >= 0);
  if (c.accident >= 0 && (c.datetime >= 0 || c.year >= 0) && crashLocation) {
    return {
      kind: "crashes",
      sheet,
      rows: body.map((r, i) => {
        const dt = c.datetime >= 0 ? r[c.datetime] : "";
        const year =
          c.year >= 0 && r[c.year] !== ""
            ? String(r[c.year])
            : String(yearIn(dt) ?? (typeof dt === "number" ? "" : ""));
        return {
          row: rowNo(i),
          accident: String(r[c.accident] ?? "").trim(),
          year,
          datetime: String(dt ?? ""),
          fromAt: c.fromAt >= 0 ? String(r[c.fromAt] ?? "") : "At",
          direction: c.direction >= 0 ? String(r[c.direction] ?? "") : "",
          distance: c.distance >= 0 ? num(r[c.distance]) : undefined,
          street: c.street >= 0 ? String(r[c.street] ?? "") : "",
          crossStreet: c.cross >= 0 ? String(r[c.cross] ?? "") : "",
          lat: c.lat >= 0 ? num(r[c.lat]) : undefined,
          lon: c.lon >= 0 ? num(r[c.lon]) : undefined,
        };
      }),
    };
  }
  const k = Object.fromEntries(
    Object.entries(countColumns).map(([key, v]) => [key, col(v)]),
  ) as Record<keyof typeof countColumns, number>;
  const vpdCells = body.some((r) => r.some((v) => typeof v === "string" && /\d\s*vpd/i.test(v)));
  const hasVolume = k.volume >= 0 || vpdCells;
  const hasPlace = k.on >= 0 || k.id >= 0 || (k.lat >= 0 && k.lon >= 0);
  if (hasVolume && hasPlace && k.on >= 0) {
    // The year: a year column, the sheet name, title cells above the
    // header, then the file name.
    const fromColumn = k.year >= 0 ? yearIn(body.find((r) => r[k.year] !== "")?.[k.year]) : undefined;
    const fromSheet = yearIn(sheet);
    const fromTitle = rows
      .slice(0, at)
      .flat()
      .map(yearIn)
      .find((y) => y !== undefined);
    const fromName = yearIn(fileName.replace(/\.[^.]+$/, ""));
    const [year, yearFrom] =
      fromColumn !== undefined
        ? [fromColumn, "the year column"]
        : fromSheet !== undefined
          ? [fromSheet, "the sheet name"]
          : fromTitle !== undefined
            ? [fromTitle, "the title"]
            : fromName !== undefined
              ? [fromName, "the file name"]
              : [undefined, undefined];
    return {
      kind: "counts",
      sheet,
      year,
      yearFrom,
      rows: body.map((r, i) => ({
        row: rowNo(i),
        locId: k.id >= 0 ? String(r[k.id] ?? "") : "",
        on: String(r[k.on] ?? "").trim(),
        from: k.from >= 0 ? String(r[k.from] ?? "") : "",
        to: k.to >= 0 ? String(r[k.to] ?? "") : "",
        lat: k.lat >= 0 ? num(r[k.lat]) : undefined,
        lon: k.lon >= 0 ? num(r[k.lon]) : undefined,
        texts: r.filter((v): v is string => typeof v === "string" && /vpd/i.test(v)),
        latest: k.volume >= 0 ? num(r[k.volume]) : undefined,
        roadClass: k.roadClass >= 0 ? String(r[k.roadClass] ?? "").trim() : "",
      })),
    };
  }
  // Not ours. Only call it traffic data when it really has counts.
  const missing = !hasVolume
    ? "Couldn’t find a daily volume column."
    : k.on < 0
      ? "Couldn’t find a road (ON / ON_ROAD) column."
      : c.accident < 0
        ? "Couldn’t find an accident or report number column."
        : "Couldn’t find the columns Norman Flow needs.";
  return { kind: "none", reason: missing, trafficLike: hasVolume };
}

// ---- Capacity for a segment that gets its first count ----------------------
/** City lane text → the ACOG facility and its LOS E capacity (segkmz.facility). */
export function laneFacility(lanes: string | undefined) {
  const t = (lanes ?? "").toLowerCase();
  const m = t.match(/^\s*(\d+)/);
  let n = m ? Number(m[1]) : 2;
  const cap = capacityTable as Record<string, { e?: number }>;
  if (t.includes("one-way"))
    return { facility: "One-way street (per lane)", capacity: cap["one-way per lane"].e! * n, oneWay: true };
  if (t.includes("center turn")) n += 1;
  const div = t.includes("divided") && !t.includes("undivided");
  const pick = (facility: string, key: string) => ({ facility, capacity: cap[key].e!, oneWay: false });
  if (n <= 2) return pick("2-lane arterial", "2-lane arterial");
  if (n === 3) return pick("3-lane arterial (center turn lane)", "3-lane arterial (2 lanes + center turn lane)");
  if (n === 4) return div ? pick("4-lane arterial (divided)", "4-lane arterial, divided") : pick("4-lane arterial (undivided)", "4-lane arterial, undivided");
  if (n === 5) return div ? pick("4-lane arterial (divided)", "4-lane arterial, divided") : pick("5-lane arterial (center turn lane)", "5-lane arterial");
  return div ? pick("6-lane arterial (divided)", "6-lane arterial, divided") : pick("6-lane arterial (undivided)", "6-lane arterial, undivided");
}

// ---- Re-ranking -------------------------------------------------------------
/** Ward and citywide ranks for the rankings rows, with the app's (= the Excel tool's) rules. */
export function rerank(rows: SegmentSummary[], segments: Segment[]): SegmentSummary[] {
  const wardsOf = new Map(segments.map((s) => [s.id, s.wards]));
  const asResult = (r: SegmentSummary) =>
    ({
      id: r.id,
      road: r.id,
      wards: wardsOf.get(r.id) ?? [],
      maxVolume: r.volume,
      capacity: r.capacity,
      vc: r.vc,
      collisions: r.collisions,
      rankable: true,
      flags: [],
    }) as unknown as SegmentResult;
  const all = rows.map(asResult);
  const city = rankSegments(all);
  const wardRanks = new Map<string, Record<number, number>>();
  for (let ward = 1; ward <= 8; ward++)
    for (const s of rankSegments(all.filter((x) => x.wards.includes(ward))).combined)
      wardRanks.set(s.id, { ...wardRanks.get(s.id), [ward]: s.combinedRank! });
  const cityRank = (list: SegmentResult[], id: string, f: "vcRank" | "collisionRank" | "combinedRank") =>
    list.find((s) => s.id === id)?.[f];
  return rows.map((r) => ({
    ...r,
    wardRanks: wardRanks.get(r.id) ?? {},
    cityVcRank: cityRank(city.vc, r.id, "vcRank"),
    cityCollisionRank: cityRank(city.collisions, r.id, "collisionRank"),
    cityCombinedRank: cityRank(city.combined, r.id, "combinedRank"),
  }));
}

export type RankMove = {
  id: string;
  /** "Lindsey St · Berry Rd → Jenkins Ave" */
  road: string;
  ward: number;
  list: "vc" | "collisions" | "combined";
  /** Rank before and after (undefined: not on that list). */
  before?: number;
  after?: number;
};
export type RankMoves = { segments: number; wards: number; list: RankMove[] };

/** Segments whose rank changed in any ward list, in how many wards, and each change. */
export function rankChanges(before: SegmentSummary[], after: SegmentSummary[], segments: Segment[]): RankMoves {
  const ranks = (rows: SegmentSummary[]) => {
    const wardsOf = new Map(segments.map((s) => [s.id, s.wards]));
    const out = new Map<string, number>();
    const all = rows.map(
      (r) =>
        ({ id: r.id, road: r.id, wards: wardsOf.get(r.id) ?? [], maxVolume: r.volume, capacity: r.capacity, vc: r.vc, collisions: r.collisions, rankable: true, flags: [] }) as unknown as SegmentResult,
    );
    for (let w = 1; w <= 8; w++) {
      const lists = rankSegments(all.filter((x) => x.wards.includes(w)));
      for (const s of lists.vc) out.set(`${w}|vc|${s.id}`, s.vcRank!);
      for (const s of lists.collisions) out.set(`${w}|collisions|${s.id}`, s.collisionRank!);
      for (const s of lists.combined) out.set(`${w}|combined|${s.id}`, s.combinedRank!);
    }
    return out;
  };
  const a = ranks(before);
  const b = ranks(after);
  const segmentsMoved = new Set<string>();
  const wardsMoved = new Set<number>();
  const list: RankMove[] = [];
  const name = label(segments);
  for (const key of new Set([...a.keys(), ...b.keys()]))
    if (a.get(key) !== b.get(key)) {
      const [w, kind, ...rest] = key.split("|");
      const id = rest.join("|");
      segmentsMoved.add(id);
      wardsMoved.add(Number(w));
      list.push({ id, road: name(id), ward: Number(w), list: kind as RankMove["list"], before: a.get(key), after: b.get(key) });
    }
  const order = ["combined", "vc", "collisions"];
  list.sort(
    (x, y) =>
      x.ward - y.ward ||
      order.indexOf(x.list) - order.indexOf(y.list) ||
      (x.after ?? 1e9) - (y.after ?? 1e9) ||
      (x.id < y.id ? -1 : 1),
  );
  return { segments: segmentsMoved.size, wards: wardsMoved.size, list };
}

/** Segment key → "Road · From → To" (the key itself when it isn't loaded). */
const label = (segments: Segment[]) => {
  const byId = new Map(segments.map((s) => [s.id, s]));
  return (id: string) => {
    const s = byId.get(id);
    return s ? roadLabel(s) : id;
  };
};

// ---- Counts -----------------------------------------------------------------
export type CountChoice = {
  year: number;
  /** "rankings": counts toward highest counts; "history": shown only, ranks unchanged. */
  use: "rankings" | "history";
  /** The year is already loaded: replace it, or keep both. */
  sameYear?: "replace" | "keep";
};
export type CountReport = {
  year: number;
  rows: number;
  matched: number;
  notMatched: { row: number; road: string; from: string; to: string; reason: string }[];
  segmentsChanged: number;
  newlyRanked: number;
  /** Each segment's usable count this year (for road pages and Year by year). */
  volumes: Record<string, number>;
  moved: RankMoves;
  /** What the import cleaned (from the team's rules; the same whatever is chosen). */
  changes: CleanChange[];
  /** What happened to every row (the import report). */
  detail: ImportReportBody;
};

/** The rule for an old year: older than every loaded year, or 5+ years older than the newest. */
export function isOldYear(year: number, loaded: number[]) {
  if (!loaded.length) return false;
  return year < Math.min(...loaded) || year < Math.max(...loaded) - 5;
}

/** A road name as written, for "standardized" checks (case and spaces ignored). */
const asWritten = (name: string | undefined) => (name ?? "").toUpperCase().replace(/\s+/g, " ").trim();

export function applyCounts(
  inputs: Inputs,
  rows: CountRow[],
  choice: CountChoice,
  yearly?: Record<number, Record<string, number>>,
  /** The admin's cleaning choices on the import preview (Accept everything by default). */
  clean?: CleanChoices,
): { summaries: SegmentSummary[]; report: CountReport } {
  const segments = inputs.segments;
  const current = inputs.summaries ?? [];
  const byId = new Map(current.map((r) => [r.id, r]));
  const segById = new Map(segments.map((s) => [s.id, s]));
  const rowByNo = new Map(rows.map((r) => [r.row, r]));
  const oneWay = (id: string) =>
    byId.get(id)?.facility.startsWith("One-way") ?? laneFacility(segById.get(id)?.laneText).oneWay;
  const allMatches = matchCounts(rows, segments);
  const single = new Set(
    allMatches.filter((m) => m.directions === 1 && m.segment && !oneWay(m.segment)).map((m) => m.row),
  );
  const isCollector = (id: string) => /collector/i.test(segById.get(id)?.preparedStatus ?? "");
  const renamed = (row: number, id: string) =>
    asWritten(rowByNo.get(row)?.on) !== asWritten(segById.get(id)?.road ?? id.split(" | ")[0]);
  const reasonKey = (reason: string): CountReason =>
    /collector/i.test(reason)
      ? "collector"
      : /typo|no volume/i.test(reason)
        ? "typo"
        : /one.direction/i.test(reason)
          ? "oneDirection"
          : /highway 9/i.test(reason)
            ? "highway"
            : "notMatched";
  /** Every rule applied with the given "Keep original" choices (none = the team's rules). */
  const evaluate = (keep?: Keep) => {
    const matches = keep
      ? allMatches.map((m) =>
          m.segment && keep("countStreetName", m.row) && renamed(m.row, m.segment) ? { ...m, segment: "" } : m,
        )
      : allMatches;
    const usable = (m: (typeof matches)[number]) => {
      const u = countUsable(m, oneWay, single);
      if (!u.use && keep && u.reason === "Only one direction counted" && keep("oneDirection", m.row))
        return { use: true, reason: "" };
      return u;
    };
    const volumes: Record<string, number> = {};
    const reasonByRow = new Map<number, string>();
    const best = new Map<string, { volume: number; row: number }>();
    const byRow = new Map<number, typeof matches>();
    for (const m of matches) {
      byRow.set(m.row, [...(byRow.get(m.row) ?? []), m]);
      const u = usable(m);
      const collector = isCollector(m.segment);
      if (u.use && !collector) {
        volumes[m.segment] = Math.max(volumes[m.segment] ?? 0, m.volume!);
        if (!best.has(m.segment) || m.volume! > best.get(m.segment)!.volume)
          best.set(m.segment, { volume: m.volume!, row: m.row });
      } else reasonByRow.set(m.row, collector ? "Collector road (City rule)" : u.reason);
    }
    const matchedRows = new Set(matches.filter((m) => m.segment).map((m) => m.row));
    // The import report: each row used, or why not (the same rules as above).
    const outcome = (r: CountRow): CountOutcome => {
      if (!r.on) return { use: false, reason: "noRoad" };
      const ms = (byRow.get(r.row) ?? []).filter((m) => m.segment);
      if (!ms.length) return { use: false, reason: "notMatched" };
      const ok = ms.filter((m) => usable(m).use && !isCollector(m.segment));
      const mine = ok.filter((m) => best.get(m.segment)?.row === r.row);
      if (mine.length)
        return { use: true, segments: [...new Map(mine.map((m) => [m.segment, { id: m.segment, volume: m.volume! }])).values()] };
      if (ok.length) {
        const top = best.get(ok[0].segment)!;
        return {
          use: false,
          reason: "duplicate",
          segment: ok[0].segment,
          detail: `Row ${top.row} kept (${top.volume.toLocaleString("en-US")} vpd)`,
        };
      }
      const first = ms[0];
      const reason = isCollector(first.segment) ? "Collector road (City rule)" : usable(first).reason;
      return { use: false, reason: reasonKey(reason), segment: first.segment, detail: reason };
    };
    const notMatched: CountReport["notMatched"] = [];
    for (const r of rows)
      if (r.on && !matchedRows.has(r.row))
        notMatched.push({ row: r.row, road: r.on, from: r.from, to: r.to, reason: reasonByRow.get(r.row) ?? "Not on a study segment" });
    return { volumes, matchedRows, outcome, notMatched };
  };
  const base = evaluate();
  // What the import cleans, from the team's rules (stable whatever is chosen).
  const changes: CleanChange[] = [];
  for (const r of rows) {
    const o = base.outcome(r);
    const record = [r.locId && `Loc ID ${r.locId}`, r.on && displayRoad(r.on)].filter(Boolean).join(" · ") || "Count";
    const volume = String(r.latest ?? r.texts.join(" / "));
    if (o.use) {
      const seg = o.segments.map((x) => segById.get(x.id)).find((x) => x && renamed(r.row, x.id));
      if (seg) changes.push(change("countStreetName", r.row, record, r.on, `Standardized to ${displayRoad(seg.road)}`));
      continue;
    }
    const kind: CleanKind = {
      noRoad: "noRoad",
      notMatched: "countNotMatched",
      collector: "collector",
      typo: "blankCount",
      oneDirection: "oneDirection",
      highway: "highway9",
      duplicate: "lowerCount",
    }[o.reason] as CleanKind;
    const why =
      o.reason === "duplicate"
        ? `A higher count is used for this segment: ${o.detail}`
        : undefined;
    changes.push(change(kind, r.row, record, kind === "noRoad" || kind === "countNotMatched" ? `${r.on}${r.from || r.to ? ` (${r.from} → ${r.to})` : ""}`.trim() || volume : volume, undefined, why));
  }
  const keep = keeper(clean);
  const run = keep ? evaluate(keep) : base;
  const { volumes, matchedRows, notMatched } = run;
  let segmentsChanged = 0;
  let newlyRanked = 0;
  let next = current;
  if (choice.use === "rankings") {
    next = current.map((r) => ({ ...r }));
    for (const [id, v] of Object.entries(volumes)) {
      const row = next.find((r) => r.id === id);
      if (row) {
        // Replace this year: drop the old value for it when it set the highest count.
        const otherYears =
          choice.sameYear === "replace" && yearly
            ? Math.max(
                0,
                ...Object.entries(yearly)
                  .filter(([y]) => Number(y) !== choice.year)
                  .map(([, vols]) => vols[id] ?? 0),
              )
            : row.volume;
        const replacedTop =
          choice.sameYear === "replace" && yearly?.[choice.year]?.[id] === row.volume;
        const highest = Math.max(replacedTop ? otherYears : row.volume, v);
        if (highest !== row.volume) {
          row.volume = highest;
          row.vc = highest / row.capacity;
          segmentsChanged++;
        }
      } else {
        const seg = segById.get(id);
        if (!seg || /collector/i.test(seg.preparedStatus ?? "")) continue;
        const fac = laneFacility(seg.laneText);
        // A first count: crashes already placed on it count too.
        const crashes = (inputs.crashPoints ?? []).filter((p) => p.segment === id).length;
        next.push({
          id,
          vc: v / fac.capacity,
          wardRanks: {},
          volume: v,
          collisions: crashes,
          capacity: fac.capacity,
          facility: fac.facility,
          laneSource: "City street data",
          source: newCountSource,
        });
        newlyRanked++;
        segmentsChanged++;
      }
    }
    next = rerank(next, segments);
  }
  return {
    summaries: next,
    report: {
      year: choice.year,
      rows: rows.filter((r) => r.on).length,
      matched: matchedRows.size,
      notMatched,
      segmentsChanged,
      newlyRanked,
      volumes,
      moved: rankChanges(current, next, segments),
      changes,
      detail: {
        ...countReportBody(rows, run.outcome, label(segments), {
          year: choice.year,
          history: choice.use === "history",
        }),
        cleaning: cleaningRecord(changes, clean),
      },
    },
  };
}

// ---- Crashes ----------------------------------------------------------------
export type CrashReport = {
  rows: number;
  newCrashes: number;
  duplicates: number;
  alreadyLoaded: number;
  privateProperty: number;
  outsideNorman: number;
  placed: number;
  notPlaced: number;
  moved: RankMoves;
  /** What the import cleaned (from the team's rules; the same whatever is chosen). */
  changes: CleanChange[];
  /** What happened to every row (the import report). */
  detail: ImportReportBody;
};
const inNormanBox = (lat?: number, lon?: number) =>
  lat !== undefined && lon !== undefined && lat >= 35 && lat <= 35.5 && lon >= -97.7 && lon <= -97;

export function applyCrashes(
  inputs: Inputs,
  rows: CrashRow[],
  /** The admin's cleaning choices on the import preview (Accept everything by default). */
  clean?: CleanChoices,
): { summaries: SegmentSummary[]; crashPoints: CrashPoint[]; report: CrashReport } {
  const existing = new Set((inputs.crashPoints ?? []).map((p) => p.id));
  const segById = new Map(inputs.segments.map((s) => [s.id, s]));
  const outside = (r: CrashRow) =>
    r.lat !== undefined && r.lon !== undefined && r.lat > 34 && r.lat < 36.5 && !inNormanBox(r.lat, r.lon);
  /** The street name the crash was placed by, as written in the file. */
  const nameUsed = (r: CrashRow, a: CrashAssign) =>
    a.role === "intersection cross street" ? r.crossStreet : r.street;
  const renamed = (r: CrashRow, a: CrashAssign) =>
    asWritten(nameUsed(r, a)) !== asWritten(segById.get(a.segment)?.road ?? a.segment.split(" | ")[0]);
  /** Every rule applied with the given "Keep original" choices (none = the team's rules). */
  const evaluate = (keep?: Keep) => {
    // Merged by ID: crashes already loaded are skipped, so nothing counts twice.
    const fresh = rows
      .filter((r) =>
        r.accident ? !existing.has(r.accident) || !!keep?.("alreadyLoaded", r.row) : !!keep?.("noNumber", r.row),
      )
      .map((r) => (r.accident ? r : { ...r, accident: `No number (row ${r.row})` }));
    const placed = placeCrashes(
      fresh,
      inputs.segments,
      keep && {
        privateProperty: (row) => keep("parkingLot", row),
        duplicate: (row) => keep("duplicateCrash", row),
      },
    );
    const byRow = new Map(fresh.map((r) => [r.row, r]));
    // A street name kept as written only matches a road spelled the same.
    const assignments = keep
      ? placed.assignments.map((a) =>
          a.segment && keep("crashStreetName", a.row) && renamed(byRow.get(a.row)!, a)
            ? { ...a, segment: "", role: "" as const, status: "Unmatched - not on a study segment" }
            : a,
        )
      : placed.assignments;
    const droppedRow = new Map(placed.dropped.map((d) => [d.row, d.kept]));
    const assigned = new Map<number, CrashAssign[]>();
    for (const a of assignments) assigned.set(a.row, [...(assigned.get(a.row) ?? []), a]);
    const outcome = (r: CrashRow): CrashOutcome => {
      const f = byRow.get(r.row);
      if (!f) return r.accident ? { use: false, reason: "alreadyLoaded" } : { use: false, reason: "noNumber" };
      const kept = droppedRow.get(r.row);
      if (kept !== undefined) return { use: false, reason: "duplicate", detail: `Row ${kept} kept` };
      const as = assigned.get(r.row) ?? [];
      const on = [...new Set(as.filter((a) => a.segment).map((a) => a.segment))];
      if (on.length) return { use: true, segments: on };
      const status = as[0]?.status ?? "";
      if (status.startsWith("Excluded")) return { use: false, reason: "privateProperty" };
      if (/coordinates/i.test(status)) return { use: false, reason: "location" };
      if (outside(r)) return { use: false, reason: "outside" };
      return { use: false, reason: "notOnSegment" };
    };
    return { fresh, byRow, assignments, duplicates: placed.duplicates, droppedRow, assigned, outcome };
  };
  const base = evaluate();
  // What the import cleans, from the team's rules (stable whatever is chosen).
  const changes: CleanChange[] = [];
  for (const r of rows) {
    const o = base.outcome(r);
    const record = r.accident ? `Accident #${r.accident}` : "No accident number";
    const where = [r.street, r.crossStreet].filter((x) => x.trim()).join(" & ");
    const original = [readableDate(r.datetime), where].filter(Boolean).join(" · ");
    if (o.use) {
      const a = (base.assigned.get(r.row) ?? []).find((x) => x.segment && renamed(r, x));
      if (a)
        changes.push(
          change("crashStreetName", r.row, record, nameUsed(r, a), `Standardized to ${displayRoad(segById.get(a.segment)?.road ?? a.segment)}`),
        );
      continue;
    }
    const kind: CleanKind = {
      noNumber: "noNumber",
      alreadyLoaded: "alreadyLoaded",
      duplicate: "duplicateCrash",
      privateProperty: "parkingLot",
      location: "noLocation",
      outside: "outsideNorman",
      notOnSegment: "notNearRoad",
    }[o.reason] as CleanKind;
    const why =
      o.reason === "duplicate"
        ? `Duplicate of row ${base.droppedRow.get(r.row)!.toLocaleString("en-US")} (same year, accident number, date and time)`
        : undefined;
    changes.push(change(kind, r.row, record, original, undefined, why));
  }
  const keep = keeper(clean);
  const run = keep ? evaluate(keep) : base;
  const { assignments, byRow } = run;
  const perSegment: Record<string, number> = {};
  for (const a of assignments) if (a.segment) perSegment[a.segment] = (perSegment[a.segment] ?? 0) + 1;
  const current = inputs.summaries ?? [];
  const next = rerank(
    current.map((r) => ({ ...r, collisions: r.collisions + (perSegment[r.id] ?? 0) })),
    inputs.segments,
  );
  // New crash points for the hotspot map (one per crash, where it was placed).
  const firstByKey = new Map<string, CrashAssign>();
  for (const a of assignments) if (!firstByKey.has(a.crashKey)) firstByKey.set(a.crashKey, a);
  const added: CrashPoint[] = [...firstByKey.values()]
    .filter((a) => !a.status.startsWith("Excluded"))
    .flatMap((a) => {
      const r = byRow.get(a.row)!;
      const point = r.lat !== undefined && r.lon !== undefined ? ([r.lat, r.lon] as [number, number]) : undefined;
      if (!point || !inNormanBox(...point)) return [];
      const year = Number(r.year) || Number(String(r.datetime).slice(0, 4)) || 0;
      return [{
        // A crash kept although it's already loaded gets its own id.
        id: existing.has(r.accident) ? `${r.accident} (row ${r.row})` : r.accident,
        point,
        year,
        date: String(r.datetime).slice(0, 10),
        street: r.street,
        crossStreet: r.crossStreet,
        segment: a.segment,
        onStudySegment: Boolean(a.segment),
        source: "uploaded",
      }];
    });
  const keys = new Set(assignments.map((a) => a.crashKey));
  const placedKeys = new Set(assignments.filter((a) => a.segment).map((a) => a.crashKey));
  return {
    summaries: next,
    crashPoints: [...(inputs.crashPoints ?? []), ...added],
    report: {
      rows: rows.length,
      newCrashes: keys.size,
      duplicates: run.duplicates,
      alreadyLoaded: rows.filter((r) => r.accident && existing.has(r.accident) && !byRow.has(r.row)).length,
      privateProperty: new Set(assignments.filter((a) => a.status.startsWith("Excluded")).map((a) => a.crashKey)).size,
      outsideNorman: run.fresh.filter(outside).length,
      placed: placedKeys.size,
      notPlaced: keys.size - placedKeys.size,
      moved: rankChanges(current, next, inputs.segments),
      changes,
      detail: {
        ...crashReportBody(rows, run.outcome, label(inputs.segments), {}),
        cleaning: cleaningRecord(changes, clean),
      },
    },
  };
}
