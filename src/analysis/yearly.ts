import yearly from "../../assets/data/derived/yearly-rankings.json";

/**
 * Each count year ranked citywide on its own, from yearly_rankings.csv (built
 * by scripts/build-yearly-rankings.cjs). For comparing years only: the main
 * rankings use each segment's highest count and every crash, and don't change.
 */
export type YearRow = (typeof yearly.years)[number]["rows"][number];
export type RankingYear = (typeof yearly.years)[number];

export const rankingYears: RankingYear[] = yearly.years;

/** The #1 combined segment(s) for a year: more than one when tied. */
export const yearLeaders = (year: RankingYear) =>
  year.rows.filter((r) => r.rank === 1);

/** Segments ranked 10th or better (more than 10 rows when ranks tie). */
export const yearTopTen = (year: RankingYear) =>
  year.rows.filter((r) => r.rank <= 10);

/** Ranks two or more segments share in a year. */
export function yearTies(year: RankingYear) {
  const seen = new Set<number>(),
    tied = new Set<number>();
  for (const r of year.rows) {
    if (seen.has(r.rank)) tied.add(r.rank);
    seen.add(r.rank);
  }
  return tied;
}
