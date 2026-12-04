// Raw traffic counts and crash records matched to road segments with the
// exact rules of the team's tools: a line-by-line port of the Colab
// notebook's rebuild_volumes.py and assign_crashes.py, which give the same
// results as the Excel tool (assets/data/downloads/
// Norman_Flow_Rankings_Tool_clean.ipynb). Pure TypeScript.
//
// `__tests__/raw-parity.test.ts` runs the notebook's Python on the same
// inputs and checks every match is identical.
import type { Segment } from "./types";

// ---- Geometry: the notebook's flat projection (metres) ---------------------
const LAT0 = 35.22;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 110540.0;
type P = [number, number];
export const xy = (lon: number, lat: number): P => [lon * KX, lat * KY];
export const lonLat = ([x, y]: P): [number, number] => [x / KX, y / KY];

type Geo = Map<string, P[]>;
/** Segment key → its line in metres (each segment is one line). */
export function segmentGeo(segments: Pick<Segment, "id" | "geometry">[]): Geo {
  return new Map(
    segments.map((s) => [s.id, s.geometry.map(([lat, lon]) => xy(lon, lat))]),
  );
}

/** Shortest distance from p to a segment's line (metres). */
function dSeg(p: P, line: P[]) {
  if (line.length === 1) return Math.hypot(p[0] - line[0][0], p[1] - line[0][1]);
  let best = 1e18;
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const ab: P = [b[0] - a[0], b[1] - a[1]];
    let L = ab[0] ** 2 + ab[1] ** 2;
    if (L === 0) L = 1e-9;
    const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / L));
    best = Math.min(best, Math.hypot(a[0] + ab[0] * t - p[0], a[1] + ab[1] * t - p[1]));
  }
  return best;
}

/** The point where two roads meet: their closest vertices, when within `limit` m. */
function crossPoint(geo: Geo, ka: string[], kb: string[], limit: number): P | null {
  let best = Infinity;
  let at: P | null = null;
  for (const k of ka)
    for (const a of geo.get(k) ?? [])
      for (const k2 of kb)
        for (const b of geo.get(k2) ?? []) {
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (d < best) {
            best = d;
            at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          }
        }
  return best < limit ? at : null;
}

const roadOf = (key: string) => key.split(" | ")[0];
const sorted = (geo: Geo, p: P, keys: string[]) =>
  keys
    .map((k) => [dSeg(p, geo.get(k)!), k] as [number, string])
    .sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));

// ---- Traffic counts (rebuild_volumes.py) -----------------------------------
const QUADS = new Set(["NE", "NW", "SE", "SW", "NE/SE", "NW/SW", "NE/NW", "SE/SW"]);
const TYPES = new Set(["AVE", "ST", "RD", "BLVD", "DR", "PKWY", "HWY", "LN", "WAY", "CT", "PL", "CIR"]);
const ALIAS: [string, string][] = [
  ["ROCKCREEK", "ROCK CREEK"],
  ["IMHOFF RD W", "IMHOFF"],
  ["HWY 9", "STATE HWY 9"],
  ["SH 9", "STATE HWY 9"],
  ["SH-9", "STATE HWY 9"],
];

/** A road name's core for matching counts ("12th Ave. NE" → "12TH"). */
export function countCore(name: unknown) {
  let s = String(name ?? "").toUpperCase();
  const m = s.match(/^\s*\(([^)]*)\)/); // FY23 corrected label in parentheses
  if (m) s = m[1];
  s = s.replace(/[.,]/g, " ");
  s = s.replace(/(\d+)\s+(TH|ST|ND|RD)\b/g, "$1$2");
  let t = s.split(/\s+/).filter(Boolean);
  for (const [a, b] of ALIAS) if (t.join(" ") === a) t = b.split(" ");
  if (t.length > 1 && ["N", "S", "E", "W", "NE", "NW", "SE", "SW"].includes(t[0])) t = t.slice(1);
  if (t.length > 1 && ["N", "S", "E", "W"].includes(t[t.length - 1])) t = t.slice(0, -1);
  if (t.length && QUADS.has(t[t.length - 1])) t = t.slice(0, -1);
  if (t.length > 1 && TYPES.has(t[t.length - 1])) t = t.slice(0, -1);
  if (t.length && QUADS.has(t[t.length - 1])) t = t.slice(0, -1);
  return t.join(" ");
}

/**
 * A directional count like "NB 2,009vpd - 55mph / SB 1,889vpd": both
 * directions added. Returns [total, directions]; directions -1 = a typo in
 * the source (not used).
 */
export function parseDirectional(text: unknown): [number | null, number] {
  if (typeof text !== "string") return [null, 0];
  const T = text.toUpperCase().replace(/(\d),\s+(\d{3})(?!\d)/g, "$1,$2");
  let pairs: [string, string][] = [...T.matchAll(/\b(NB|SB|EB|WB)\s*([\d,]{3,})/g)].map(
    (m) => [m[1], m[2]],
  );
  const bare = [...T.matchAll(/([\d,]{3,})\s*VPD/g)].map((m): [string, string] => ["?", m[1]]);
  if (bare.length > pairs.length) pairs = bare;
  if (bare.length > [...T.matchAll(/\b(NB|SB|EB|WB)\s*[\d,]{3,}/g)].length) {
    const found = [...T.matchAll(/\b(NB|SB|EB|WB)\b/g)].map((m) => m[1]);
    pairs = bare.map(([, x], i) => [found[i] ?? "?", x]);
  }
  for (const [, x] of pairs)
    if (x.includes(",") && !/^\d{1,3}(,\d{3})+$/.test(x)) return [null, -1];
  const nums = pairs.map(([, x]) => Number(x.replace(/,/g, "")));
  let dirs = pairs.map(([d]) => d).filter((d) => d !== "?");
  if (pairs.length >= 2 && new Set(dirs).size < 2) dirs = ["A", "B"];
  if (T.includes("ONE WAY")) dirs = ["ONEWAY", "X"];
  return [nums.length ? nums.reduce((a, b) => a + b, 0) : null, new Set(dirs).size];
}

export type CountRow = {
  /** The row's number in its sheet (header = 1). */
  row: number;
  locId: string;
  on: string;
  from: string;
  to: string;
  lat?: number;
  lon?: number;
  /** Cells with "vpd" in them (directional counts). */
  texts: string[];
  /** A numeric Latest / AADT / daily volume cell. */
  latest?: number;
  roadClass: string;
};
export type CountMatch = {
  row: number;
  source: "directions" | "latest" | "typo" | "none";
  volume: number | null;
  directions: number;
  segment: string;
  distance?: number;
  located: string;
  roadClass: string;
};

/** Every count row matched to a segment (one result per volume value), as rebuild_volumes.py. */
export function matchCounts(rows: CountRow[], segments: Pick<Segment, "id" | "geometry">[]) {
  const geo = segmentGeo(segments);
  const byCore = new Map<string, string[]>();
  for (const key of geo.keys()) {
    const c = countCore(roadOf(key));
    byCore.set(c, [...(byCore.get(c) ?? []), key]);
  }
  const cross = (a: string, b: string) => {
    const ka = byCore.get(countCore(a)) ?? [];
    const kb = byCore.get(countCore(b)) ?? [];
    if (!ka.length || !kb.length || countCore(a) === countCore(b)) return null;
    return crossPoint(geo, ka, kb, 80);
  };
  const out: CountMatch[] = [];
  for (const r of rows) {
    if (!r.on) continue;
    const vals: Omit<CountMatch, "segment" | "distance" | "located" | "roadClass" | "row">[] = [];
    for (const t of r.texts) {
      const [tot, nd] = parseDirectional(t);
      if (nd === -1) vals.push({ source: "typo", volume: null, directions: 0 });
      else if (tot) vals.push({ source: "directions", volume: tot, directions: nd });
    }
    if (r.latest !== undefined && Number.isFinite(r.latest))
      vals.push({ source: "latest", volume: Math.trunc(r.latest), directions: 2 });
    let p: P | null = null;
    let how = "";
    if (r.lat !== undefined && r.lon !== undefined && r.lat > 34 && r.lat < 36.5) {
      p = xy(r.lon, r.lat);
      how = "count coordinates";
    } else {
      const pa = cross(r.on, r.from);
      const pb = cross(r.on, r.to);
      if (pa && pb) {
        p = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
        how = "midpoint of From/To intersections";
      }
    }
    let segment = "";
    let distance: number | undefined;
    const cands = byCore.get(countCore(r.on)) ?? [];
    if (p && cands.length) {
      const ds = sorted(geo, p, cands);
      distance = Math.round(ds[0][0] * 10) / 10;
      if (ds[0][0] <= 150) segment = ds[0][1];
    }
    if (p && !segment && how === "count coordinates") {
      const dd = sorted(geo, p, [...geo.keys()]);
      if (dd[0][0] <= 15) {
        segment = dd[0][1];
        distance = Math.round(dd[0][0] * 10) / 10;
        how = "count coordinates (point lies on this segment)";
      }
    }
    for (const v of vals.length ? vals : [{ source: "none" as const, volume: null, directions: 0 }])
      out.push({ ...v, row: r.row, segment, distance, located: how, roadClass: r.roadClass });
  }
  return out;
}

/**
 * Whether a matched count is used (build_verified.py `use_reason`): on a
 * study segment, not State Highway 9, with a volume, not one direction of a
 * two-way road, and not on a road the count sheet classes as Collector.
 */
export function countUsable(
  m: CountMatch,
  oneWay: (segment: string) => boolean,
  singleRows: Set<number>,
): { use: boolean; reason: string } {
  if (!m.segment) return { use: false, reason: "Not on a study segment" };
  if (m.segment.includes("STATE HWY 9")) return { use: false, reason: "State Highway 9" };
  if (m.volume === null)
    return { use: false, reason: m.source === "typo" ? "Typo in the count text" : "No volume in the row" };
  if (m.directions === 1 && !oneWay(m.segment))
    return { use: false, reason: "Only one direction counted" };
  if (m.source === "latest" && singleRows.has(m.row))
    return { use: false, reason: "“Latest” repeats a one-direction count" };
  if (m.roadClass === "Collector") return { use: false, reason: "Collector road (City rule)" };
  return { use: true, reason: "" };
}

// ---- Crashes (assign_crashes.py) -------------------------------------------
const CRASH_TYPES = TYPES;
/** A road name's core for placing crashes. */
export function crashCore(name: unknown) {
  let t = String(name ?? "").toUpperCase().replace(/\./g, " ").split(/\s+/).filter(Boolean);
  if (t.length > 1 && ["N", "S", "E", "W"].includes(t[0])) t = t.slice(1);
  if (t.length && QUADS.has(t[t.length - 1])) t = t.slice(0, -1);
  if (t.length > 1 && CRASH_TYPES.has(t[t.length - 1])) t = t.slice(0, -1);
  return t.join(" ");
}

export type CrashRow = {
  row: number;
  accident: string;
  year: string;
  datetime: string;
  fromAt: string;
  direction: string;
  /** Feet; 9999 or blank = unknown. */
  distance?: number;
  /** StreetName / XStreetName (the parts used to match). */
  street: string;
  crossStreet: string;
  lat?: number;
  lon?: number;
};
export type CrashAssign = {
  row: number;
  /** Year|AccidentNumber|datetime: one crash, even when entered twice. */
  crashKey: string;
  accident: string;
  segment: string;
  role: "" | "street" | "intersection street" | "intersection cross street";
  match?: number;
  status: string;
  point?: [number, number];
};

const DIRS: Record<string, P> = {
  DirectionNorth: [0, 1],
  DirectionSouth: [0, -1],
  DirectionEast: [1, 0],
  DirectionWest: [-1, 0],
};
/** "North", "N", "DirectionNorth" → "DirectionNorth". */
export function normDirection(d: string) {
  const s = d.trim().toUpperCase().replace(/^DIRECTION/, "");
  const m = { N: "North", NORTH: "North", S: "South", SOUTH: "South", E: "East", EAST: "East", W: "West", WEST: "West" }[s];
  return m ? `Direction${m}` : d;
}

/** Every crash placed on its segment(s), duplicates removed, as assign_crashes.py. */
export function placeCrashes(
  rows: CrashRow[],
  segments: Pick<Segment, "id" | "geometry">[],
  /**
   * The admin's "Keep original" choices on the import preview (none by
   * default, which is exactly the notebook's rules): place a parking-lot crash
   * anyway, or keep a duplicate record as well as the one kept.
   */
  options?: { privateProperty?: (row: number) => boolean; duplicate?: (row: number) => boolean },
) {
  const geo = segmentGeo(segments);
  const byCore = new Map<string, string[]>();
  for (const key of geo.keys()) {
    const c = crashCore(roadOf(key));
    byCore.set(c, [...(byCore.get(c) ?? []), key]);
  }
  const match = (street: string, p: P, at: boolean): [string[], number | null] => {
    const cands = byCore.get(crashCore(street)) ?? [];
    if (!cands.length) return [[], null];
    const ds = sorted(geo, p, cands);
    if (ds[0][0] > 150) return [[], ds[0][0]];
    const hits = [ds[0][1]];
    if (at)
      for (const [d, k] of ds.slice(1)) if (d <= 30 && ds[0][0] <= 30) hits.push(k);
    return [hits, ds[0][0]];
  };
  const locate = (a: string, b: string) => {
    const ka = byCore.get(crashCore(a)) ?? [];
    const kb = byCore.get(crashCore(b)) ?? [];
    if (!ka.length || !kb.length || crashCore(a) === crashCore(b)) return null;
    return crossPoint(geo, ka, kb, 60);
  };
  const out: CrashAssign[] = [];
  for (const r of rows) {
    let street = r.street.trim();
    let xst = r.crossStreet.trim();
    const base = {
      row: r.row,
      crashKey: `${r.year}|${r.accident}|${r.datetime}`,
      accident: r.accident,
    };
    if (`${street} ${xst}`.toUpperCase().includes("PRIVATE PROPERTY") && !options?.privateProperty?.(r.row)) {
      out.push({ ...base, segment: "", role: "", status: "Excluded - private property" });
      continue;
    }
    const badCoords = r.lat === undefined || r.lon === undefined || !(r.lat > 34 && r.lat < 36.5);
    let recovered = false;
    let pt: P | null = null;
    if (badCoords) {
      const parts = [...street.split("/").map((x) => x.trim()), ...(xst ? [xst] : [])];
      pt = parts.length >= 2 ? locate(parts[0], parts[1]) : null;
      if (pt) {
        street = parts[0];
        xst = parts[1];
        recovered = true;
      }
    }
    if (!recovered && badCoords) {
      out.push({ ...base, segment: "", role: "", status: "Unmatched - missing/invalid coordinates" });
      continue;
    }
    let p: P = recovered ? pt! : xy(r.lon!, r.lat!);
    const direction = normDirection(r.direction);
    if (r.fromAt.trim().toLowerCase() === "from") {
      if (r.distance !== undefined && r.distance < 9999 && DIRS[direction]) {
        const [dx, dy] = DIRS[direction];
        p = [p[0] + dx * r.distance * 0.3048, p[1] + dy * r.distance * 0.3048];
      }
      const [hits, d] = match(street, p, false);
      out.push(
        hits.length
          ? { ...base, segment: hits[0], role: "street", match: Math.round(d! * 10) / 10, status: "Assigned", point: lonLat(p) }
          : { ...base, segment: "", role: "", match: d === null ? undefined : Math.round(d * 10) / 10, status: "Unmatched - not on a study segment", point: lonLat(p) },
      );
    } else {
      let got = false;
      for (const [role, st] of [
        ["intersection street", street],
        ["intersection cross street", xst],
      ] as const) {
        const [hits, d] = match(st, p, true);
        for (const h of hits) {
          out.push({ ...base, segment: h, role, match: Math.round(d! * 10) / 10, status: "Assigned", point: lonLat(p) });
          got = true;
        }
      }
      if (!got) out.push({ ...base, segment: "", role: "", status: "Unmatched - not on a study segment", point: lonLat(p) });
    }
  }
  // Duplicate police records (same Year + AccidentNumber + datetime): keep
  // one per crash, the source row whose placement fits its road best.
  const byRow = new Map<number, { ok: boolean; m: number; key: string }>();
  for (const a of out) {
    const s = byRow.get(a.row) ?? { ok: false, m: 1e9, key: a.crashKey };
    s.ok ||= a.status.startsWith("Assigned");
    if (a.match !== undefined) s.m = Math.min(s.m, a.match);
    byRow.set(a.row, s);
  }
  const keep = new Map<string, number>();
  [...byRow.entries()]
    .sort((x, y) => Number(y[1].ok) - Number(x[1].ok) || x[1].m - y[1].m || x[0] - y[0])
    .forEach(([row, s]) => {
      if (!keep.has(s.key)) keep.set(s.key, row);
    });
  const kept = new Set(keep.values());
  // Duplicates the admin chose to keep count too ("Keep original").
  if (options?.duplicate) for (const row of byRow.keys()) if (!kept.has(row) && options.duplicate(row)) kept.add(row);
  return {
    assignments: out.filter((a) => kept.has(a.row)),
    duplicates: byRow.size - kept.size,
    /** Each duplicate row left out, and the row kept for that crash. */
    dropped: [...byRow.entries()]
      .filter(([row]) => !kept.has(row))
      .map(([row, s]) => ({ row, kept: keep.get(s.key)! })),
  };
}
