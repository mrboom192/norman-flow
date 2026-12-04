// Finalize data, the pure part: what an admin's data would publish (its
// label, summary numbers and rank changes per ward), the /landing segment
// list made from it, and checks on a downloaded dataset. No network here;
// src/services/officialData.ts uploads and downloads.
import { countYearsText } from "./dataYears";
import type { LandingSegment } from "./landing";
import { laneFacility } from "./rawUpdate";
import type { Inputs, RankKind, Results } from "./types";

export const officialMarker = "norman-flow-official-data";
export const officialFormat = 1;

/** The file everyone downloads: the files layered on the bundled FY26 data. */
export type OfficialDataset<F> = {
  marker: typeof officialMarker;
  format: number;
  id: string;
  label: string;
  publishedAt: string;
  files: F[];
};

/** "FY2027 counts + 2027 crashes" from the new count years and crash years. */
export function officialLabel(newCountYears: number[], newCrashYears: number[]) {
  const parts: string[] = [];
  if (newCountYears.length)
    parts.push(`${newCountYears.map((y) => `FY${y}`).join(", ")} counts`);
  if (newCrashYears.length) parts.push(`${newCrashYears.join(", ")} crashes`);
  return parts.length ? parts.join(" + ") : "Updated data";
}

export type OfficialSummary = {
  /** "FY19, FY21, FY23, FY25, FY26, FY27" */
  years: string;
  segments: number;
  /** Crash records loaded (police-recorded). */
  crashes: number;
  rankedRoads: number;
  overCapacity: number;
  /** Ward → number of segments whose rank changes in any of its 3 lists. */
  rankChanges: Record<number, number>;
  /**
   * What the imported raw files cleaned and the choices made (Finalize data
   * publishes exactly those results). Empty when no raw file was imported.
   */
  cleaning?: string[];
};

const kinds: RankKind[] = ["vc", "collisions", "combined"];
const rankOf = { vc: "vcRank", collisions: "collisionRank", combined: "combinedRank" } as const;

/** Segments whose rank changes (or that join or leave a list), per ward. */
export function rankChangesByWard(before: Results | null, after: Results) {
  const out: Record<number, number> = {};
  for (let ward = 1; ward <= 8; ward++) {
    const changed = new Set<string>();
    for (const kind of kinds) {
      const was = new Map(
        (before?.wards[ward]?.[kind] ?? []).map((r) => [r.id, r[rankOf[kind]]]),
      );
      const now = after.wards[ward]?.[kind] ?? [];
      for (const r of now) if (was.get(r.id) !== r[rankOf[kind]]) changed.add(r.id);
      const ids = new Set(now.map((r) => r.id));
      for (const id of was.keys()) if (!ids.has(id)) changed.add(id);
    }
    out[ward] = changed.size;
  }
  return out;
}

export function officialSummary(
  inputs: Inputs,
  results: Results,
  before: Results | null,
  countYears: number[],
): OfficialSummary {
  const ranked = new Set<string>();
  let over = 0;
  for (let ward = 1; ward <= 8; ward++)
    for (const r of results.wards[ward]?.vc ?? []) {
      if (!ranked.has(r.id) && (r.vc ?? 0) >= 1) over++;
      ranked.add(r.id);
    }
  return {
    years: countYears.length ? countYearsText(countYears) : "",
    segments: inputs.segments.length,
    crashes: inputs.crashPoints?.length ?? 0,
    rankedRoads: ranked.size,
    overCapacity: over,
    rankChanges: rankChangesByWard(before, results),
  };
}

/**
 * The /landing page's segment list from the published data: every ranked
 * segment with its count, capacity, V/C and crashes, plus each unranked
 * study segment (not collector roads) with a default capacity from its lanes
 * (as scripts/build-landing-data.cjs does for the bundled data).
 */
export function landingSegmentsFrom(inputs: Inputs): LandingSegment[] {
  const byId = new Map(inputs.segments.map((s) => [s.id, s]));
  const out: LandingSegment[] = [];
  const seen = new Set<string>();
  for (const r of inputs.summaries ?? []) {
    const s = byId.get(r.id);
    if (!s) continue;
    seen.add(r.id);
    out.push({
      id: r.id,
      road: s.road,
      from: s.from ?? "",
      to: s.to ?? "",
      wards: s.wards,
      miles: s.lengthMi,
      volume: r.volume,
      capacity: r.capacity,
      vc: r.vc,
      collisions: r.collisions,
      facility: r.facility,
    });
  }
  for (const s of inputs.segments) {
    if (seen.has(s.id) || /collector/i.test(s.preparedStatus ?? "")) continue;
    const lane = laneFacility(s.laneText);
    out.push({
      id: s.id,
      road: s.road,
      from: s.from ?? "",
      to: s.to ?? "",
      wards: s.wards,
      miles: s.lengthMi,
      facility: lane.facility,
      capacity: lane.capacity,
      lanes: s.laneText,
    });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** A downloaded dataset: checked before anything uses it. */
export function readOfficialDataset<F>(text: string, id: string): OfficialDataset<F> {
  let parsed: OfficialDataset<F>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The official data file is damaged.");
  }
  if (parsed?.marker !== officialMarker || !Array.isArray(parsed.files))
    throw new Error("The official data file isn’t a Norman Flow dataset.");
  if (parsed.format > officialFormat)
    throw new Error("The official data needs a newer version of Norman Flow.");
  if (parsed.id !== id) throw new Error("The official data file belongs to another version.");
  return parsed;
}
