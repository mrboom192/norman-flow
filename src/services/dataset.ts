// Which rankings are on screen: the bundled official results, an imported
// results file, an in-app (unofficial) calculation, or a what-if preset.
import type { Results, Settings } from "../analysis/types";
import { type DatasetFile, isFoundation, isPersonalUpload, type OfficialInfo } from "../store/useFlow";
import { bundledCountYears, dataYearsText } from "../analysis/dataYears";

/** The count years in the bundled data (FY19, FY21, FY23, FY25, FY26). */
export const baseCountYears = bundledCountYears;

/** Every count year loaded: the bundled ones and uploaded years (history included). */
export function loadedCountYears(files: DatasetFile[]) {
  return [...new Set([...baseCountYears, ...files.flatMap((f) => (f.countYear ? [f.countYear.year] : []))])].sort();
}

/** The count years the rankings use: the bundled ones and uploaded years used in rankings. */
export function rankingCountYears(files: DatasetFile[]) {
  return [
    ...new Set([
      ...baseCountYears,
      ...files.flatMap((f) => (f.countYear?.use === "rankings" ? [f.countYear.year] : [])),
    ]),
  ].sort();
}

/** The loaded crash records' dates (the same file `combine` uses). */
export function crashDatesOf(files: DatasetFile[]) {
  const crashFiles = files.filter((f) => f.data.crashPoints);
  const active =
    [...crashFiles].reverse().find((f) => f.source !== "base") ??
    crashFiles[crashFiles.length - 1];
  return (active?.data.crashPoints ?? []).map((p) => p.date);
}

/**
 * "Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026": the count years in the
 * rankings and the crash records' dates, named apart because they're
 * different data (fiscal count years vs. calendar crash dates).
 */
export function rankingYearsLabel(files: DatasetFile[]) {
  return dataYearsText(rankingCountYears(files), crashDatesOf(files));
}

/** The published official version these files carry (none: the bundled FY26 data). */
export const officialInfoOf = (files: DatasetFile[]) =>
  files.find((f) => f.source === "official")?.official;

/** The count years named in a version label ("FY2027 counts + 2027 crashes" → [2027]). */
export function labelCountYears(label: string) {
  return [...label.matchAll(/FY ?(\d{4}|\d{2})\b/g)].map((m) =>
    m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]),
  );
}

/** "FY27": the newest count year in a version (the original bundled data: FY26). */
export function versionYear(label: string, isOriginal = false) {
  const years = isOriginal ? [] : labelCountYears(label);
  const newest = Math.max(...(years.length ? years : baseCountYears));
  return `FY${String(newest).slice(-2)}`;
}

/**
 * "FY27": the official base everyone shares now (the published version, or
 * the bundled FY26 data). What Restore goes back to.
 */
export function officialYear(files: DatasetFile[]) {
  const info = officialInfoOf(files);
  const years = [
    ...rankingCountYears(files.filter(isFoundation)),
    ...(info && !info.isOriginal ? labelCountYears(info.label) : []),
  ];
  return `FY${String(Math.max(...years)).slice(-2)}`;
}

/** "Restore official rankings (FY27)": the button that goes back to the official base. */
export const restoreLabel = (files: DatasetFile[]) =>
  `Restore official rankings (${officialYear(files)})`;

/**
 * What follows "Current rankings · ": the official version's name and date
 * ("FY2027 counts + 2027 crashes · Published Dec 3, 2026"), or for the
 * bundled data the data years ("Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026").
 */
export function currentDataLabel(files: DatasetFile[]) {
  const official = officialInfoOf(files);
  return official
    ? `${official.label} · Published ${shortDate(official.publishedAt)}`
    : rankingYearsLabel(files);
}

export type DatasetKind = "official" | "imported" | "unofficial" | "none";
export type Dataset = {
  kind: DatasetKind;
  /** "Viewing base data …" line for banners. */
  viewing: string;
  /** Set when a custom capacity preset is active. */
  whatIf?: string;
  /** Short tag for export file names, e.g. "Our-2026". */
  fileTag: string;
  /** One-line description for export headers. */
  header: string;
};

export function describeDataset(
  results: Results | null,
  files: DatasetFile[],
  settings?: Settings,
): Dataset {
  const preset = settings?.capacityPreset;
  const whatIf = preset
    ? `What-if view: capacities from “${preset.name}”. Our baseline rankings are available separately.`
    : undefined;
  const presetTag = preset
    ? `-WhatIf-${preset.name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "")}`
    : "";
  const uploads = files.filter(isPersonalUpload);
  const raw = uploads.some(
    (f) => f.data.traffic.length || f.data.collisions.length,
  );
  // "file.csv" or "file.csv and 2 more", plus the latest import date.
  const names = uploads.length
    ? uploads[uploads.length - 1].name +
      (uploads.length > 1 ? ` and ${uploads.length - 1} more` : "")
    : "";
  const latest = uploads
    .map((f) => f.importedAt)
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop();
  const added = latest
    ? `, added ${new Date(latest).toLocaleDateString()}`
    : "";
  const base: Omit<Dataset, "fileTag" | "header" | "whatIf"> = !results
    ? { kind: "none", viewing: "No rankings loaded yet." }
    : raw
      ? {
          kind: "unofficial",
          viewing: `Viewing base data plus your uploaded data, recalculated in the app: ${names}${added}.`,
        }
      : uploads.length
        ? {
            kind: results.official || preset ? "imported" : "unofficial",
            viewing: `Viewing base data plus your uploaded data: ${names}${added}. ${rankingYearsLabel(files)}.`,
          }
        : !results.official && !preset
          ? {
              kind: "unofficial",
              viewing:
                "Viewing base data with changed in-app analysis settings.",
            }
          : {
              kind: "official",
              // The team's current rankings (not official City results).
              viewing: `Current rankings · ${currentDataLabel(files)}`,
            };
  const tag =
    base.kind === "official"
      ? "Our-2026"
      : base.kind === "imported"
        ? "Imported"
        : "In-App";
  return {
    ...base,
    whatIf,
    fileTag: tag + presetTag,
    // Under a what-if preset the rankings aren't official, only the file is.
    header: [
      base.kind === "official"
        ? whatIf
          ? `Dataset: current rankings file (${currentDataLabel(files)}).`
          : `Dataset: current rankings (${currentDataLabel(files)}).`
        : base.viewing.replace(/^Viewing /, "Dataset: "),
      whatIf,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

/** Date of the bundled FY26 data (the corrected City export). */
export const baseDataDate = "2026-11-24";

const shortDate = (iso: string) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(`${iso}T12:00:00Z`)
    : new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
};

/**
 * The Rankings data chip: "FY26 data · Updated Nov 24, 2026" for the bundled
 * data, "Restored · <date>" after Restore original rankings, and
 * "Updated · <date>" after an import or a loaded saved version.
 */
/**
 * The one date the app shows for "updated", from the same source everywhere
 * (Home, Rankings, PDFs): the bundled data's date, or the last data change.
 * Always "Nov 24, 2026" style.
 */
export function dataUpdatedDate(
  event: { kind: "updated" | "restored"; at: string } | null,
  uploads: number,
  official?: OfficialInfo,
) {
  if (official && !uploads) return shortDate(official.publishedAt);
  if (event?.kind === "restored" || (event?.kind === "updated" && uploads))
    return shortDate(event.at);
  return shortDate(baseDataDate);
}

export function dataChipText(
  event: { kind: "updated" | "restored"; at: string } | null,
  uploads: number,
  official?: OfficialInfo,
) {
  // The published official version, unless this device has its own uploads.
  if (official && !uploads)
    return `${official.label} · Published ${shortDate(official.publishedAt)}`;
  if (event?.kind === "restored") return `Restored · ${shortDate(event.at)}`;
  if (event?.kind === "updated" && uploads)
    return `Updated · ${shortDate(event.at)}`;
  return `FY26 data · Updated ${shortDate(baseDataDate)}`;
}
