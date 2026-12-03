// What years the data covers, worded the same everywhere: traffic counts are
// fiscal count years (FY19, FY21, FY23, FY25, FY26; not consecutive, so always listed), crashes are calendar dates (2016 through
// Aug 11, 2026). They're different data, so the two are always named apart:
// "Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026". Pure.
import yearly from "../../assets/data/derived/yearly-rankings.json";
import { crashCleaning } from "../config/crashCleaning";

/** The bundled count years (FY19, FY21, FY23, FY25, FY26). */
export const bundledCountYears = (yearly as { years: { year: number }[] }).years.map((y) => y.year);

const fy = (year: number) => `FY${String(year).slice(-2)}`;

/**
 * "FY19, FY21, FY23, FY25, FY26": every count year, listed (they aren't
 * consecutive, so never a range). The bundled ones when none are given.
 */
export function countYearsText(years: number[] = bundledCountYears) {
  return [...new Set(years.length ? years : bundledCountYears)]
    .sort()
    .map(fy)
    .join(", ");
}

/** "5 count years: FY19, FY21, FY23, FY25, FY26", where there's room. */
export function countYearsLong(years: number[] = bundledCountYears) {
  const n = new Set(years.length ? years : bundledCountYears).size;
  return `${n} count year${n === 1 ? "" : "s"}: ${countYearsText(years)}`;
}

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthNames: Record<string, string> = {
  january: "01", february: "02", march: "03", april: "04", may: "05", june: "06",
  july: "07", august: "08", september: "09", october: "10", november: "11", december: "12",
};

/** The bundled crash records' first and last day, as ISO dates. */
function bundledCrashDays(): [string, string] {
  const days = [...crashCleaning.dateRange.matchAll(/(\w+) (\d+), (\d{4})/g)].map(
    (m) => `${m[3]}-${monthNames[m[1].toLowerCase()] ?? "01"}-${m[2].padStart(2, "0")}`,
  );
  return [days[0], days[days.length - 1]];
}

/**
 * "2016–Aug 2026" from the crash records' dates (ISO), naming the last month
 * when the last year isn't complete; "2016–2025" when it is. The bundled
 * records' range when no dates are given.
 */
export function crashRangeText(dates: string[] = []) {
  // One pass for the first and last day (tens of thousands of records).
  let first = "",
    last = "";
  for (const d of dates) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(d)) continue;
    const day = d.slice(0, 10);
    if (!first || day < first) first = day;
    if (!last || day > last) last = day;
  }
  if (!first) [first, last] = bundledCrashDays();
  const end =
    last.slice(5, 10) === "12-31"
      ? last.slice(0, 4)
      : `${months[Number(last.slice(5, 7)) - 1]} ${last.slice(0, 4)}`;
  return `${first.slice(0, 4)}–${end}`;
}

/** "Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026". */
export function dataYearsText(countYears?: number[], crashDates?: string[]) {
  return `Traffic counts ${countYearsText(countYears)} · Crashes ${crashRangeText(crashDates)}`;
}
