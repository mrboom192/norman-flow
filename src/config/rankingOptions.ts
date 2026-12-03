// The Rankings screen's ranking types and sort options. Shared by the screen
// and the chatbot's app guide (src/config/appGuide.ts), so both say the same.
import type { RankingSort } from "../analysis/rankings";
import type { RankKind } from "../analysis/types";

export const sorts: Record<RankingSort, string> = {
  rank: "Final rank",
  combinedScore: "Combined score",
  vc: "V/C ratio",
  collisions: "Collisions",
  maxVolume: "Traffic volume",
  lanes: "Lanes",
  road: "Road name",
};
// The Sort sheet lists the four main fields first, then the others.
export const sortFields: RankingSort[] = [
  "rank",
  "vc",
  "collisions",
  "road",
  "maxVolume",
  "lanes",
  "combinedScore",
];
export const kinds: { key: RankKind; label: string; description: string }[] = [
  {
    key: "vc",
    label: "V/C ratio",
    description: "Traffic volume ÷ LOS E capacity",
  },
  {
    key: "collisions",
    label: "Collisions",
    description: "Crashes on the segment",
  },
  {
    key: "combined",
    label: "Combined",
    description: "V/C rank + collision rank",
  },
];
