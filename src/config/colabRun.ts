// Results from the team's Google Colab run, the run that built the official
// 2026 rankings from the City's raw files (see the "Norman Flow: Scripted
// Method" guide). The app shows these on Analysis review for the official
// results, because the app itself doesn't reprocess the raw records then.
import { crashCleaning } from "./crashCleaning";

export const colabRun = {
  traffic: { rows: 502, matched: 501, unmatched: 1 },
  collisions: {
    placed: crashCleaning.placedOnStudySegment,
    noUsableLocation: crashCleaning.noUsableLocation,
    notOnStudySegment: crashCleaning.notOnStudySegment,
    /** 532 + 3,172 */
    unmatched: crashCleaning.noUsableLocation + crashCleaning.notOnStudySegment,
    parkingLotExcluded: crashCleaning.privateProperty,
  },
  laneChecks: { checked: 38, stillNeeded: 0 },
};
