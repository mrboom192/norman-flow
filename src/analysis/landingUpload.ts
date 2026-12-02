// Uploads on /landing use the app's own engine: the page's edits are turned
// into the app's rankings rows, the upload goes through the same
// `applyRawUploads` (counts and crashes, src/services/rawImport.ts) or is a
// results file from the Excel tool / Colab, and the re-ranked rows come back
// as the page's edits. So /landing, the app and the Excel tool always give
// the same ranks for the same files.
import { applyRawUploads, type RawChoice, type RawPreview } from "../services/rawImport";
import { type DatasetFile } from "../store/useFlow";
import type { LandingSegment, Overrides, Values } from "./landing";
import { newCountSource } from "./prepared";
import { laneFacility, rerank } from "./rawUpdate";
import { type CrashPoint, emptyInputs, type Inputs, type SegmentSummary } from "./types";

/** The City's rankings rows with the page's edits applied (and re-ranked). */
export function summariesWithEdits(
  base: Inputs,
  overrides: Overrides,
): SegmentSummary[] {
  const rows = (base.summaries ?? []).map((r) => ({ ...r }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const segById = new Map(base.segments.map((s) => [s.id, s]));
  for (const [id, o] of Object.entries(overrides)) {
    const row = byId.get(id);
    if (row) {
      if (o.volume !== undefined) row.volume = o.volume;
      if (o.capacity !== undefined) row.capacity = o.capacity;
      if (o.collisions !== undefined) row.collisions = o.collisions;
      if (o.volume !== undefined || o.capacity !== undefined)
        row.vc = row.volume / row.capacity;
    } else if (o.volume !== undefined) {
      // A segment with no count until now (an edit gave it one).
      const seg = segById.get(id);
      if (!seg || /collector/i.test(seg.preparedStatus ?? "")) continue;
      const fac = laneFacility(seg.laneText);
      const capacity = o.capacity ?? fac.capacity;
      rows.push({
        id,
        vc: o.volume / capacity,
        wardRanks: {},
        volume: o.volume,
        collisions: o.collisions ?? 0,
        capacity,
        facility: fac.facility,
        laneSource: "City street data",
        source: newCountSource,
      });
    }
  }
  return rerank(rows, base.segments);
}

/** The page's edits that turn the City's data into these rows. */
export function editsFromSummaries(
  rows: SegmentSummary[],
  city: LandingSegment[],
): Overrides {
  const cityById = new Map(city.map((s) => [s.id, s]));
  const out: Overrides = {};
  for (const r of rows) {
    const c = cityById.get(r.id);
    if (!c) continue;
    const v: Values = {};
    if (r.volume !== c.volume) v.volume = r.volume;
    if (r.capacity !== c.capacity) v.capacity = r.capacity;
    if (r.collisions !== c.collisions) v.collisions = r.collisions;
    if (Object.keys(v).length) out[r.id] = v;
  }
  return out;
}

export type LandingUpload = {
  overrides: Overrides;
  /** Crashes added by uploads on this page (so the same crash never counts twice). */
  addedCrashes: CrashPoint[];
  previews: RawPreview[];
  /** "Excel tool results" when the file was a results file. */
  results?: string;
};

/**
 * Applies one parsed upload (counts, crashes, or a results file) on top of
 * the City's data and the page's edits.
 */
export function applyLandingUpload({
  baseFiles,
  overrides,
  addedCrashes,
  upload,
  choice,
  city,
}: {
  baseFiles: DatasetFile[];
  overrides: Overrides;
  addedCrashes: CrashPoint[];
  upload: DatasetFile;
  choice: RawChoice;
  city: LandingSegment[];
}): LandingUpload {
  const base = combineBase(baseFiles);
  if (upload.data.summaries && !upload.raw) {
    // The Excel tool or the Colab results file: its rows are the rankings.
    return {
      overrides: editsFromSummaries(rerank(upload.data.summaries, base.segments), city),
      addedCrashes,
      previews: [],
      results: `${upload.data.summaries.length} ranked segments from ${upload.name}`,
    };
  }
  // The page's current state, as the app's files: the City's files plus one
  // results file holding the edits and the crashes added here.
  const current: DatasetFile = {
    source: "uploaded",
    name: "landing edits",
    type: "LANDING",
    summary: "",
    data: {
      ...emptyInputs(),
      summaries: summariesWithEdits(base, overrides),
      crashPoints: [...(base.crashPoints ?? []), ...addedCrashes],
    },
    visible: true,
  };
  const { files, previews } = applyRawUploads(
    [...baseFiles, current],
    [upload],
    { [upload.name]: choice },
  );
  const derived = files[0];
  if (!derived)
    return { overrides, addedCrashes, previews };
  const known = new Set([...(base.crashPoints ?? []), ...addedCrashes].map((p) => p.id));
  return {
    overrides: editsFromSummaries(derived.data.summaries ?? [], city),
    addedCrashes: [
      ...addedCrashes,
      ...(derived.data.crashPoints ?? []).filter((p) => !known.has(p.id)),
    ],
    previews,
  };
}

// The last file of each kind wins: the official version's files come after
// the bundled ones.
function combineBase(files: DatasetFile[]): Inputs {
  const last = (has: (f: DatasetFile) => unknown) => [...files].reverse().find(has);
  return {
    ...emptyInputs(),
    segments: last((f) => f.data.segments.length)?.data.segments ?? [],
    wards: last((f) => f.data.wards.length)?.data.wards ?? [],
    summaries: last((f) => f.data.summaries)?.data.summaries,
    crashPoints: last((f) => f.data.crashPoints)?.data.crashPoints,
  };
}
