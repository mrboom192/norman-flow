// "Download cleaning report" on the import preview: every change the import
// makes, in every file, with the choice made (Accepted, Kept original, or
// Can't be changed). Uses the same list as the preview card.
import { cleaningCsv, recordLines } from "../analysis/cleaning";
import type { DatasetFile } from "../store/useFlow";
import { download } from "./download";
import type { RawChoice, RawPreview } from "./rawImport";

/** The one-line note at the top of the import preview. */
export const importNothingChanges = "Nothing changes until you press Import. Your file stays exactly as it is.";

export function cleaningReportCsv(previews: RawPreview[], choices: Record<string, RawChoice>) {
  return cleaningCsv(
    previews.flatMap((p) =>
      p.report ? [{ fileName: p.name, changes: p.report.changes, choices: choices[p.name]?.clean }] : [],
    ),
  );
}

export async function downloadCleaningReport(previews: RawPreview[], choices: Record<string, RawChoice>) {
  const names = previews.filter((p) => p.report).map((p) => p.name.replace(/\.[^.]+$/, ""));
  const base = names.length === 1 ? `${names[0]} - cleaning report` : "Norman Flow cleaning report";
  await download(new TextEncoder().encode(cleaningReportCsv(previews, choices)), `${base}.csv`, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
  });
}

/**
 * For exports: each imported raw file's cleaning and the choice made, e.g.
 * "ACOG FY27.xlsx: 12 duplicate crashes removed: Kept original for 1 of 12 (row 40)".
 */
export function cleaningChoiceLines(files: DatasetFile[]) {
  return files.flatMap((f) =>
    f.cleaning ? recordLines(f.cleaning).map((line) => `${f.cleaning!.fileName ?? f.name}: ${line}`) : [],
  );
}
