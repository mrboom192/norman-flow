// How the City's raw police crash records were cleaned before they were placed
// on road segments. These steps happen in the team's Colab notebook (see the
// "Norman Flow: Scripted Method" guide), before the files reach the app, so the
// app can't count them itself. The last two numbers are also counted live from
// the bundled crash points; the crash page shows the documented steps only
// when those live counts agree.
export const crashCleaning = {
  source: "Team Colab notebook (Scripted Method guide, Data Issues tab)",
  rawRecords: 23595,
  duplicates: 272,
  privateProperty: 1638,
  noUsableLocation: 532,
  /** 23,595 − 272 − 1,638 − 532 */
  usableLocation: 21153,
  /** 21,153 − 17,981: usable location, but not on any study road segment. */
  notOnStudySegment: 3172,
  placedOnStudySegment: 17981,
  dateRange: "January 1, 2016 to August 11, 2026",
};

/**
 * The last day of the crash records: { year: 2026, label: "Aug 11" }, from
 * `dateRange`, for "2026 (through Aug 11)".
 */
export function crashDataEnd() {
  const m = crashCleaning.dateRange.match(/to (\w+) (\d+), (\d{4})/);
  if (!m) return undefined;
  return { year: Number(m[3]), label: `${m[1].slice(0, 3)} ${m[2]}` };
}

/** The note on a partial last year of crashes. */
export const partialYearNote = "Partial year, not comparable to full years.";
