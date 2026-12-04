// Capacity tools: the capacity level (LOS E official, LOS C what-if) and road
// type changes for construction or lane changes. Pure TypeScript: no React
// Native imports. The app only shows the effect of a change; it never
// recommends construction or projects.
import capacity from "../config/capacity.json";
import { facilityKey } from "./capacity";
import type {
  AppliedRoadChange,
  CapacityLevel,
  CapacityTable,
  RoadChange,
  Segment,
  SegmentResult,
  Settings,
} from "./types";

const table = capacity as CapacityTable;
export const oneWayKey = "one-way per lane";
export const threeLaneKey = "3-lane arterial (2 lanes + center turn lane)";

/** The road types a segment can be changed to (ACOG arterial rows). */
export const roadTypes: { key: string; label: string }[] = [
  { key: "2-lane arterial", label: "2-lane arterial" },
  { key: threeLaneKey, label: "3-lane arterial (center turn lane)" },
  { key: "4-lane arterial, undivided", label: "4-lane arterial, undivided" },
  { key: "4-lane arterial, divided", label: "4-lane arterial, divided" },
  { key: "5-lane arterial", label: "5-lane arterial (center turn lane)" },
  { key: "6-lane arterial, undivided", label: "6-lane arterial, undivided" },
  { key: "6-lane arterial, divided", label: "6-lane arterial, divided" },
  { key: oneWayKey, label: "One-way street (per lane)" },
];

export const capacityLevels: { id: CapacityLevel; label: string }[] = [
  { id: "e", label: "LOS E – road is full (official)" },
  { id: "c", label: "LOS C – traffic flows comfortably" },
];
export const capacityLevelNote =
  "LOS C uses smaller capacities, so V/C ratios are higher and more roads reach the watch line.";
export const losCBanner = "Showing LOS C capacities – not the official rankings";
export const noLosCNote =
  "The 3-lane City guidance row has no LOS C value, so its LOS E capacity is used.";

export const levelOf = (settings?: Pick<Settings, "capacityLevel"> | null): CapacityLevel =>
  settings?.capacityLevel === "c" ? "c" : "e";
export const levelName = (level: CapacityLevel) => (level === "c" ? "LOS C" : "LOS E");

/** "2-lane arterial", or "One-way street, 2 lanes". */
export function typeLabel(key: string | undefined, lanes?: number) {
  if (!key) return "Unknown road type";
  if (key === oneWayKey)
    return lanes ? `One-way street, ${lanes} lane${lanes === 1 ? "" : "s"}` : "One-way street (per lane)";
  return roadTypes.find((t) => t.key === key)?.label ?? key;
}

/**
 * A road type's capacity at a capacity level. One-way rows are per lane.
 * Types without an LOS C value (the 3-lane City guidance row) fall back to LOS E.
 */
export function typeCapacity(
  key: string,
  level: CapacityLevel,
  lanes = 1,
  capacities: CapacityTable = table,
): { capacity?: number; fellBack: boolean } {
  const row = capacities[key] ?? table[key];
  if (!row) return { fellBack: false };
  const per = key === oneWayKey ? Math.max(1, lanes) : 1;
  if (level === "c" && row.c === undefined) return { capacity: row.e * per, fellBack: true };
  return { capacity: (level === "c" ? row.c! : row.e) * per, fellBack: false };
}

/** The capacity-table row a segment uses now (before any change). */
export function segmentTypeKey(s: Pick<Segment, "facility" | "lanes" | "travelDirection" | "divided">) {
  const fromFacility = s.facility ? facilityKey(s.facility) : undefined;
  if (fromFacility) return fromFacility;
  if (/one[ -]?way/i.test(s.travelDirection ?? "")) return oneWayKey;
  const lanes = s.lanes ?? undefined;
  if (!lanes) return undefined;
  if (lanes === 4 || lanes === 6) return `${lanes}-lane arterial, ${s.divided ? "divided" : "undivided"}`;
  if (lanes === 3) return threeLaneKey;
  if (lanes === 5) return "5-lane arterial";
  if (lanes <= 2) return "2-lane arterial";
  return "6-lane arterial, undivided";
}

/** Lanes of a one-way segment, from its LOS E capacity (22,000 = 2 × 11,000). */
export function oneWayLanes(s: Pick<SegmentResult, "capacity" | "lanes">) {
  const per = table[oneWayKey].e;
  if (s.capacity && s.capacity % per === 0) return s.capacity / per;
  return s.lanes ?? 1;
}

/** The change that applies to a segment: this person's first, else the official one. */
export function changeFor(settings: Pick<Settings, "roadChanges" | "officialRoadChanges"> | undefined, id: string) {
  const mine = settings?.roadChanges?.[id];
  if (mine) return { change: mine, official: false };
  const official = settings?.officialRoadChanges?.[id];
  return official ? { change: official, official: true } : undefined;
}

/**
 * Applies the capacity level and any road change to a segment whose capacity
 * (LOS E, or a custom preset) is already set. Mutates the pipeline's row.
 */
export function applyCapacityTools(s: SegmentResult, settings: Settings, capacities: CapacityTable) {
  const level = levelOf(settings);
  const found = changeFor(settings, s.id);
  const key = segmentTypeKey(s);
  // The segment's own capacity at this level.
  let own = s.capacity;
  if (level === "c" && s.capacity) {
    const row = key ? table[key] : undefined;
    if (row?.c !== undefined) own = Math.round((row.c * s.capacity) / row.e);
    else s.noLosC = true;
  }
  if (!found) {
    s.capacity = own;
    return;
  }
  const { change, official } = found;
  const lanes = change.type === oneWayKey ? Math.max(1, change.lanes ?? 1) : undefined;
  const next = typeCapacity(change.type, level, lanes, capacities);
  if (next.capacity === undefined) {
    s.capacity = own;
    s.flags.push("Road change type isn't in the capacity table, so it was ignored");
    return;
  }
  const originalLanes = key === oneWayKey ? oneWayLanes(s) : undefined;
  const applied: AppliedRoadChange = {
    ...change,
    lanes,
    official,
    originalType: key ? typeLabel(key, originalLanes) : s.facility,
    originalCapacity: own,
  };
  s.roadChange = applied;
  s.noLosC = next.fellBack || undefined;
  s.capacity = next.capacity;
  s.facility = typeLabel(change.type, lanes);
  s.divided = /, divided/.test(change.type) ? true : /undivided/.test(change.type) ? false : undefined;
  s.flags = s.flags.filter((f) => f !== "Lane count unknown" && f !== "No capacity for this facility");
}

/** The lane-count type a legacy lane override meant for a segment. */
export function typeForLanes(
  s: Pick<Segment, "travelDirection" | "divided" | "facility">,
  lanes: number,
): RoadChange {
  if (/one[ -]?way/i.test(s.travelDirection ?? "") || /one[- ]?way/i.test(s.facility ?? ""))
    return { type: oneWayKey, lanes };
  if (lanes <= 2) return { type: "2-lane arterial" };
  if (lanes === 3) return { type: threeLaneKey };
  if (lanes === 5) return { type: "5-lane arterial" };
  const n = lanes >= 6 ? 6 : 4;
  return { type: `${n}-lane arterial, ${s.divided ? "divided" : "undivided"}` };
}

export const movedFromOverride = "Moved from a lane override";

/**
 * Old lane overrides ("segment ID + lane count") become road changes, so
 * nothing is lost. Returns new settings with no lane overrides left.
 */
export function migrateLaneOverrides(
  settings: Settings,
  segments: Pick<Segment, "id" | "travelDirection" | "divided" | "facility">[],
): Settings {
  const overrides = Object.entries(settings.laneOverrides ?? {});
  if (!overrides.length) return settings;
  const byId = new Map(segments.map((s) => [s.id, s]));
  const roadChanges = { ...settings.roadChanges };
  for (const [id, lanes] of overrides) {
    if (roadChanges[id] || !Number.isFinite(lanes) || lanes <= 0) continue;
    const s = byId.get(id) ?? { travelDirection: "", divided: undefined, facility: "" };
    roadChanges[id] = { ...typeForLanes(s, lanes), reason: movedFromOverride };
  }
  return { ...settings, laneOverrides: {}, roadChanges };
}

/** Changes whose end date has passed ("Construction ended – change back?"). */
export function hasEnded(change: Pick<RoadChange, "end">, today = new Date()) {
  if (!change.end || !/^\d{4}-\d{2}-\d{2}$/.test(change.end)) return false;
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return change.end < iso;
}

/** A change with a reason or dates is shown as construction (cone icon). */
export const isConstruction = (change: Pick<RoadChange, "reason" | "start" | "end">) =>
  Boolean(change.reason?.trim() || change.start || change.end) &&
  change.reason !== movedFromOverride;

/** "Changed", "Construction" or "Official road change". */
export function changeTag(change: Pick<AppliedRoadChange, "official" | "reason" | "start" | "end">) {
  if (change.official) return "Official road change";
  return isConstruction(change) ? "Construction" : "Changed";
}

/** "Changed: was 4-lane arterial, undivided" for lists and exports. */
export function changeText(s: Pick<SegmentResult, "roadChange">) {
  const c = s.roadChange;
  if (!c) return "";
  return `${changeTag(c)}: was ${c.originalType ?? "unknown type"}`;
}

/** Checks a road change before saving: a known type, lanes, sensible dates. */
export function checkChange(change: RoadChange): string | undefined {
  if (!roadTypes.some((t) => t.key === change.type)) return "Pick a road type.";
  if (change.type === oneWayKey && !(Number.isInteger(change.lanes) && change.lanes! >= 1 && change.lanes! <= 6))
    return "Enter a lane count from 1 to 6.";
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if (change.start && !date.test(change.start)) return "Write the start date as YYYY-MM-DD.";
  if (change.end && !date.test(change.end)) return "Write the end date as YYYY-MM-DD.";
  if (change.start && change.end && change.end < change.start) return "The end date is before the start date.";
  if ((change.reason ?? "").length > 200) return "Keep the reason under 200 characters.";
  return undefined;
}

/** A clean change to store (no empty strings, no server fields). */
export function cleanChange(change: RoadChange): RoadChange {
  const out: RoadChange = { type: change.type };
  if (change.type === oneWayKey) out.lanes = change.lanes;
  if (change.reason?.trim()) out.reason = change.reason.trim();
  if (change.start) out.start = change.start;
  if (change.end) out.end = change.end;
  out.at = change.at ?? new Date().toISOString();
  return out;
}
