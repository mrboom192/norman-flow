// Which rankings are on screen: the bundled official results, an imported
// results file, an in-app (unofficial) calculation, or a what-if preset.
import type { Results, Settings } from "../analysis/types";
import type { DatasetFile } from "../store/useFlow";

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
  const uploads = files.filter((f) => f.source !== "base" && !f.referenceOnly);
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
            viewing: `Viewing base data plus your uploaded data: ${names}${added}.`,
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
              viewing: "Current rankings · City of Norman data through FY26",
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
          ? "Dataset: current rankings file (City of Norman data through FY26)."
          : "Dataset: current rankings (City of Norman data through FY26)."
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
) {
  if (event?.kind === "restored" || (event?.kind === "updated" && uploads))
    return shortDate(event.at);
  return shortDate(baseDataDate);
}

export function dataChipText(
  event: { kind: "updated" | "restored"; at: string } | null,
  uploads: number,
) {
  if (event?.kind === "restored") return `Restored · ${shortDate(event.at)}`;
  if (event?.kind === "updated" && uploads)
    return `Updated · ${shortDate(event.at)}`;
  return `FY26 data · Updated ${shortDate(baseDataDate)}`;
}
