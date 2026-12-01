// When and where crashes happen, from what police recorded on the reports: time of day,
// day of week, month and season, at an intersection or along the road, and
// the count by year. Built from the crash points (dates) and
// assets/data/derived/crash-details.json (scripts/build-crash-details.cjs:
// the report's hour and its At/From coding). These describe what was
// reported, never why a crash happened or why a road ranks where it does: no
// severity, causes or fixes. Pure TypeScript.
import type { CrashPoint, SegmentResult } from "./types";

/** Shown on every chart of the page (City requirement), word for word. */
export const policeRecordedNote =
  "These are the reasons and details police recorded on the reports. They describe what was reported, not why it happened or why a road ranks where it does.";

export type DetailData = {
  /** Accident number → (hour + 1) * 3 + place (0 unknown, 1 At, 2 From). */
  details: Record<string, number>;
};

export type PatternFilter = {
  ward?: number;
  year?: number;
  segmentId?: string;
};

export const weekdayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const monthNames = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
export const seasonNames = [
  "Winter (Dec–Feb)",
  "Spring (Mar–May)",
  "Summer (Jun–Aug)",
  "Fall (Sep–Nov)",
];

/** "12 am", "1 pm", … */
export const hourLabel = (h: number) =>
  `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;

export type CrashPatterns = {
  total: number;
  /** Crashes per hour of day (0–23), and how many reports had no time. */
  hours: number[];
  noTime: number;
  /** Sunday first. */
  weekdays: number[];
  months: number[];
  seasons: number[];
  place: { intersection: number; alongRoad: number; unknown: number };
  /** Every year in the area's crash data (not limited by the year filter). */
  years: { year: number; count: number }[];
  /** The last date in the crash data, when its year is partial (YYYY-MM-DD). */
  partialThrough?: string;
};

const parseDate = (date: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m
    ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
    : undefined;
};

/**
 * Patterns for the crashes matching a filter. Citywide counts every crash
 * point; a ward counts crashes placed on its segments (a border segment
 * counts in each ward); a segment counts crashes placed on it.
 */
export function crashPatterns(
  points: CrashPoint[],
  segments: Pick<SegmentResult, "id" | "wards">[],
  data: DetailData,
  filter: PatternFilter = {},
): CrashPatterns {
  const wardsOf = new Map(segments.map((s) => [s.id, s.wards]));
  const inArea = (p: CrashPoint) =>
    (filter.segmentId === undefined || p.segment === filter.segmentId) &&
    (filter.ward === undefined ||
      Boolean(p.segment && wardsOf.get(p.segment)?.includes(filter.ward)));
  const out: CrashPatterns = {
    total: 0,
    hours: Array(24).fill(0),
    noTime: 0,
    weekdays: Array(7).fill(0),
    months: Array(12).fill(0),
    seasons: Array(4).fill(0),
    place: { intersection: 0, alongRoad: 0, unknown: 0 },
    years: [],
  };
  const byYear = new Map<number, number>();
  let last = "";
  for (const p of points) {
    if (p.date > last) last = p.date;
    if (!inArea(p)) continue;
    byYear.set(p.year, (byYear.get(p.year) ?? 0) + 1);
    if (filter.year !== undefined && p.year !== filter.year) continue;
    out.total++;
    const date = parseDate(p.date);
    if (date) {
      out.weekdays[date.getUTCDay()]++;
      const month = date.getUTCMonth();
      out.months[month]++;
      out.seasons[Math.floor(((month + 1) % 12) / 3)]++;
    }
    const code = data.details[p.id];
    const hour = code === undefined ? -1 : Math.floor(code / 3) - 1;
    if (hour >= 0) out.hours[hour]++;
    else out.noTime++;
    const place = code === undefined ? 0 : code % 3;
    if (place === 1) out.place.intersection++;
    else if (place === 2) out.place.alongRoad++;
    else out.place.unknown++;
  }
  // Every year from the first to the last in the data, zeros included.
  const allYears = [...new Set(points.map((p) => p.year))]
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (allYears.length)
    for (let y = allYears[0]; y <= allYears[allYears.length - 1]; y++)
      out.years.push({ year: y, count: byYear.get(y) ?? 0 });
  if (last && !last.endsWith("-12-31")) out.partialThrough = last;
  return out;
}

/** The busiest entries of a count list, for one-line chart summaries. */
export function busiest(counts: number[], labels: string[], n = 2) {
  return counts
    .map((count, i) => ({ label: labels[i], count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n)
    .filter((x) => x.count > 0);
}
