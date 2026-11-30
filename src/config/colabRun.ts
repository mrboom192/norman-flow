// Results from the team's Google Colab run, the run that built the official
// 2026 rankings from the City's raw files (see the "Norman Flow: Scripted
// Method" guide). The app shows these on Analysis review for the official
// results, because the app itself doesn't reprocess the raw records then.
import { crashCleaning } from "./crashCleaning";

export const colabRun = {
  traffic: {
    rows: 502,
    matched: 501,
    unmatched: 1,
    /**
     * Count rows the rankings used after cleaning (team presentation,
     * November 2026). Documented, not counted by the app.
     */
    used: 409,
  },
  /**
   * Street spellings in the count files merged into one name per road (team
   * presentation, November 2026). Documented, not counted by the app.
   */
  streetNames: { spellings: 89, roads: 43 },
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
