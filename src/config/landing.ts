// The 24 ranked lists on /landing (8 wards × V/C, collisions, combined),
// from "Norman Ward Rankings (24 Lists).xlsx" via
// scripts/build-landing-rankings.cjs. Copied as they are.
import rankings from "../../assets/data/derived/landing-rankings.json";

export type LandingRow = {
  rank: number;
  road: string;
  segment: string;
  vc?: number;
  volume?: number;
  capacity?: number;
  miles?: number;
  collisions?: number;
  vcRank?: number;
  collisionRank?: number;
  score?: number;
};
export type LandingWard = {
  ward: number;
  summary: string;
  vc: LandingRow[];
  collisions: LandingRow[];
  combined: LandingRow[];
};
export type ListKind = "combined" | "vc" | "collisions";

export const landingWards = (rankings as { wards: LandingWard[] }).wards;

export const listInfo: Record<ListKind, { label: string; about: string }> = {
  combined: {
    label: "Combined",
    about:
      "V/C rank plus collision rank. The lowest score comes first: roads near the top of both lists.",
  },
  vc: {
    label: "V/C ratio",
    about:
      "Traffic load: the highest daily traffic count divided by the road’s capacity. 1.0 or more is over capacity.",
  },
  collisions: {
    label: "Collisions",
    about: "Police-recorded collisions placed on the segment, 2016–2026.",
  },
};
