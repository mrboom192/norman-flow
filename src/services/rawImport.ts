// Turns raw count and crash uploads into re-ranked results for the import
// preview: each raw file is applied in order on top of the current data
// (src/analysis/rawUpdate.ts), and becomes a results file with no raw rows.
// The raw rows themselves are never saved.
import yearly from "../../assets/data/derived/yearly-rankings.json";
import {
  applyCounts,
  applyCrashes,
  type CountReport,
  type CrashReport,
  isOldYear,
} from "../analysis/rawUpdate";
import { type CleanChoices, cleaningRecord } from "../analysis/cleaning";
import { emptyInputs } from "../analysis/types";
import { combine, type DatasetFile } from "../store/useFlow";
import { loadedCountYears } from "./dataset";

export type RawChoice = {
  /** The year when the file doesn't say (or to correct it). */
  year?: number;
  use?: "rankings" | "history";
  sameYear?: "replace" | "keep";
  /** Accept (the default) or Keep original for each cleaning change. */
  clean?: CleanChoices;
};

export type RawPreview =
  | {
      name: string;
      kind: "counts";
      year?: number;
      yearFrom?: string;
      needsYear: boolean;
      old: boolean;
      exists: boolean;
      use: "rankings" | "history";
      sameYear: "replace" | "keep";
      report?: CountReport;
    }
  | { name: string; kind: "crashes"; report: CrashReport };

/** Each segment's count in each bundled year (from the Year by year export). */
const yearlyVolumes: Record<number, Record<string, number>> = Object.fromEntries(
  (yearly as { years: { year: number; rows: { id: string; volume: number }[] }[] }).years.map((y) => [
    y.year,
    Object.fromEntries(y.rows.map((r) => [r.id, r.volume])),
  ]),
);

export function applyRawUploads(
  current: DatasetFile[],
  parsed: DatasetFile[],
  choices: Record<string, RawChoice>,
): { files: DatasetFile[]; previews: RawPreview[] } {
  let files = [...current];
  const out: DatasetFile[] = [];
  const previews: RawPreview[] = [];
  for (const f of parsed) {
    if (!f.raw) {
      out.push(f);
      files = [...files.filter((x) => x.name !== f.name), f];
      continue;
    }
    const inputs = combine(files);
    const choice = choices[f.name] ?? {};
    if (f.raw.kind === "counts") {
      const year = choice.year ?? f.raw.year;
      const loaded = loadedCountYears(files);
      const old = year !== undefined && isOldYear(year, loaded);
      const exists = year !== undefined && loaded.includes(year);
      // An old year is history only unless chosen; a new one counts.
      const use = choice.use ?? (old ? "history" : "rankings");
      const sameYear = choice.sameYear ?? "keep";
      if (year === undefined) {
        previews.push({ name: f.name, kind: "counts", needsYear: true, old: false, exists: false, use, sameYear });
        continue;
      }
      const uploadedYears = Object.fromEntries(
        files.flatMap((x) => (x.countYear ? [[x.countYear.year, x.countYear.volumes]] : [])),
      );
      const { summaries, report } = applyCounts(
        inputs,
        f.raw.rows,
        { year, use, sameYear: exists ? sameYear : undefined },
        { ...yearlyVolumes, ...uploadedYears },
        choice.clean,
      );
      const derived: DatasetFile = {
        source: "uploaded",
        name: f.name,
        type: f.type,
        summary: `FY${year} traffic counts · ${report.matched.toLocaleString()} of ${report.rows.toLocaleString()} rows matched${use === "history" ? " · history only" : ""}`,
        data: { ...emptyInputs(), summaries, crashPoints: inputs.crashPoints },
        countYear: { year, use, volumes: report.volumes },
        cleaning: { ...cleaningRecord(report.changes, choice.clean), fileName: f.name },
        importedAt: f.importedAt,
        parserVersion: f.parserVersion,
        visible: true,
      };
      out.push(derived);
      files = [...files.filter((x) => x.name !== f.name), derived];
      previews.push({ name: f.name, kind: "counts", year, yearFrom: f.raw.yearFrom, needsYear: false, old, exists, use, sameYear, report });
    } else {
      const { summaries, crashPoints, report } = applyCrashes(inputs, f.raw.rows, choice.clean);
      const derived: DatasetFile = {
        source: "uploaded",
        name: f.name,
        type: f.type,
        summary: `Crash data · ${report.newCrashes.toLocaleString()} new crashes, ${report.placed.toLocaleString()} placed on segments`,
        data: { ...emptyInputs(), summaries, crashPoints },
        cleaning: { ...cleaningRecord(report.changes, choice.clean), fileName: f.name },
        importedAt: f.importedAt,
        parserVersion: f.parserVersion,
        visible: true,
      };
      out.push(derived);
      files = [...files.filter((x) => x.name !== f.name), derived];
      previews.push({ name: f.name, kind: "crashes", report });
    }
  }
  return { files: out, previews };
}
