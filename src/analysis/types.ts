export type Coordinate = [number, number]; // latitude, longitude
export type RawRow = Record<string, unknown>;
export type Segment = {
  id: string;
  road: string;
  index: number;
  of: number;
  lengthMi: number;
  roadTotalMi: number;
  wards: number[];
  wardMajority: number;
  start: Coordinate;
  end: Coordinate;
  geometry: Coordinate[];
  lanes: number | null;
  laneCoverage: number | null;
  preparedStatus?: string;
  publishedRanked?: boolean;
  travelDirection: string;
  /** The segments file's lane text ("4 lanes + center turn lane"), for lane-type filters. */
  laneText?: string;
  facility?: string;
  divided?: boolean;
  rankable: boolean;
  source: string;
  from?: string;
  to?: string;
};
export type Ward = { id: number; rings: Coordinate[][]; source: string };
export type Traffic = {
  id: string;
  road: string;
  point?: Coordinate;
  volume?: number;
  year?: number;
  source: string;
  raw: RawRow;
};
export type Collision = {
  id: string;
  road: string;
  crossRoad: string;
  point?: Coordinate;
  fromAt: string;
  distanceFt: number;
  direction: string;
  year?: number;
  source: string;
  raw: RawRow;
  related: Record<string, RawRow[]>;
};
export type SegmentResult = Segment & {
  summarySource?: string;
  laneSource?: string;
  maxVolume?: number;
  volumeYear?: number;
  capacity?: number;
  vc?: number;
  collisions: number | null;
  vcRank?: number;
  collisionRank?: number;
  combinedScore?: number;
  combinedRank?: number;
  flags: string[];
  /** Set when a road type change applies to this segment. */
  roadChange?: AppliedRoadChange;
  /** Set at LOS C when the road type has no LOS C value, so LOS E was used. */
  noLosC?: boolean;
};
export type Unmatched = {
  kind: "Traffic" | "Collision";
  id: string;
  road: string;
  source: string;
  reason: string;
  raw: RawRow;
};
export type RankKind = "combined" | "vc" | "collisions";
export type CapacityTable = Record<
  string,
  { c?: number; e: number; note?: string }
>;
/** A named set of LOS E capacities, keyed by capacity-table row. */
export type CapacityPreset = {
  id: string;
  name: string;
  values: Record<string, number>;
  createdAt: string;
  updatedAt: string;
};
export type SegmentSummary = {
  id: string;
  /** Full-precision V/C from the results file (volume ÷ capacity). */
  vc: number;
  /** Official combined rank in each ward the segment touches. */
  wardRanks: Record<number, number>;
  cityVcRank?: number;
  cityCollisionRank?: number;
  cityCombinedRank?: number;
  volume: number;
  collisions: number;
  capacity: number;
  facility: string;
  laneSource: string;
  source: string;
};
export type Inputs = {
  crashPoints?: CrashPoint[];
  summaries?: SegmentSummary[];
  segments: Segment[];
  wards: Ward[];
  traffic: Traffic[];
  collisions: Collision[];
};
/** Observed crash coordinates for display; never re-count these as raw collisions. */
export type CrashPoint = {
  id: string;
  point: Coordinate;
  year: number;
  date: string;
  street: string;
  crossStreet: string;
  segment: string;
  onStudySegment: boolean;
  source: string;
};
export type Settings = {
  matchDistance: number;
  laneOverrides: Record<string, number>;
  capacities: CapacityTable;
  /**
   * A custom ("what-if") capacity preset. When set, each ranked segment's
   * capacity comes from this preset by facility type, so V/C and the V/C and
   * combined ranks change; the official results file is never modified.
   */
  capacityPreset?: CapacityPreset;
  /** "e" (LOS E, official) or "c" (LOS C what-if). */
  capacityLevel?: CapacityLevel;
  /** This person's road type changes (what-ifs), by segment ID. */
  roadChanges?: Record<string, RoadChange>;
  /** Road changes an admin made official; everyone sees them. Personal ones win. */
  officialRoadChanges?: Record<string, RoadChange>;
  /** Combined weighting: the V/C weight in percent (official 50). */
  combinedWeight?: number;
};
export type CapacityLevel = "e" | "c";
/** A road type change for construction or lane changes. */
export type RoadChange = {
  /** A capacity-table row, e.g. "2-lane arterial". */
  type: string;
  /** Lane count, for "one-way per lane". */
  lanes?: number;
  reason?: string;
  /** YYYY-MM-DD. */
  start?: string;
  end?: string;
  /** When it was saved (ISO). */
  at?: string;
  /** Set on official changes (from the server). */
  officialId?: string;
  publishedBy?: string;
  publishedAt?: string;
  publishReason?: string;
};
/** What a road change did to a segment, kept on the result row. */
export type AppliedRoadChange = RoadChange & {
  official: boolean;
  /** The road's type before the change ("4-lane arterial, undivided"). */
  originalType?: string;
  /** Capacity before the change (same capacity level). */
  originalCapacity?: number;
};
export type Results = {
  rankingVersion?: number;
  /** True when every ranked value comes unchanged from the official results file. */
  official?: boolean;
  /** `official` before the Combined weighting is applied. */
  dataOfficial?: boolean;
  runAt: string;
  segments: SegmentResult[];
  wards: Record<number, Record<RankKind, SegmentResult[]>>;
  unmatched: Unmatched[];
  diagnostics: {
    countsMatched: number;
    countsUnmatched: number;
    collisionsMatched: number;
    collisionsUnmatched: number;
    laneChecks: number;
  };
  settings: Settings;
  sources: string[];
};
export const emptyInputs = (): Inputs => ({
  segments: [],
  wards: [],
  traffic: [],
  collisions: [],
});
