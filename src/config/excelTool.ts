// The Excel tool (Norman_Flow_Macro_Enabled.xlsm): file details, what's in
// it, and the "needs Excel on a computer" notice. Used by the Excel tool page,
// Downloads, Menu, the Glossary and the chatbot.
import { watchLineLabel } from "./watchLine";

export const excelToolFile = {
  name: "Norman_Flow_Macro_Enabled.xlsm",
  /** Bytes; __tests__/excel-tool-file.test.ts checks it against the file. */
  bytes: 6682014,
  /** When this version was added to the app. */
  updated: "2026-12-03",
  /** Where the file lives in the public repository (for the web viewer). */
  repoPath: "assets/data/downloads/Norman_Flow_Macro_Enabled.xlsm",
};

/** "6.4 MB · last updated Dec 3, 2026" */
export function excelToolDetails() {
  const mb = (excelToolFile.bytes / 1024 / 1024).toFixed(1);
  const [y, m, d] = excelToolFile.updated.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${mb} MB · last updated ${date}`;
}

/**
 * Microsoft's free web viewer for the workbook, read from this public
 * repository's main branch. View only: the buttons don't run there. The viewer
 * caches by link, so `?v=<updated>` makes it fetch each new version (GitHub
 * ignores the query).
 */
export const excelToolViewerUrl = `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(
  `https://raw.githubusercontent.com/mrboom192/norman-flow/main/${excelToolFile.repoPath}?v=${excelToolFile.updated}`,
)}`;

/** The workbook's sheets, in order (raw data sheets are hidden). */
export const excelToolSheets = [
  {
    name: "Start Here",
    about:
      "The dashboard with the buttons 1. Import data files, 2. Update Rankings and Restore original rankings, which data is in use, which count years are loaded, the key numbers at a glance and links to every sheet.",
  },
  {
    name: "Ward View",
    about:
      "Pick a ward and a ranking (Combined, V/C or Collisions) from the dropdowns to see that list. Save this list as PDF prints or emails it.",
  },
  {
    name: "Watch List",
    about: `Ranked roads at or above the watch line (V/C ${watchLineLabel}), highest V/C first.`,
  },
  {
    name: "Citywide Top 20",
    about:
      "The top 20 by combined score, V/C and collisions, all wards together.",
  },
  {
    name: "Yearly Top 20",
    about:
      "Pick one count year to see its top 20, using only that year’s counts and crashes.",
  },
  {
    name: "Combined, V/C and Collision Rankings",
    about: "The full ranking sheets for all 8 wards.",
  },
  {
    name: "Data Report",
    about:
      "What the last Update Rankings used and left out, and why: traffic count values read, used and not used (one direction only, typo, not on a study segment…), and crash reports placed or left out (parking lot, missing location, not on a study segment).",
  },
  {
    name: "File Format Guide",
    about:
      "How new count files and the police crash file should look: the column names it accepts, examples, what to do if a column was renamed, and why a row might not be used.",
  },
  {
    name: "Help & Glossary",
    about:
      "Common questions (a new count year, new crash reports, an update that stops) and the terms used.",
  },
];

/** How to update the rankings with the Excel tool. */
export const excelToolSteps = [
  "Open the workbook in Excel on a computer (Windows or Mac). If a yellow bar appears, click Enable Content.",
  "On Start Here, click 1. Import data files and select all the ACOG FY##.xlsx count files plus the full police crash workbook.",
  "Click 2. Update Rankings. It offers to save a backup copy first, then takes about a minute. A message says when it’s done.",
  "Check Ward View, Watch List or Citywide Top 20, then save the workbook.",
  "To use these rankings in Norman Flow, choose Add new data & re-rank and pick the saved workbook. (The app can also re-rank the City’s count and crash files directly.)",
];

export const excelToolNotice = {
  text: "The Excel tool needs Excel on a computer. Phones, tablets and Excel on the web can view the file, but the Import and Update Rankings buttons won’t work. You don’t need it to update the app: Add new data & re-rank takes the City’s files on any device.",
  downloadLabel: "Download for Excel",
  viewLabel: "Open on the web (view only)",
  confirmTitle: "Download the Excel tool?",
  confirmBody:
    "You’re on a phone or tablet. The Excel tool’s buttons only work in Excel on a computer. Download anyway?",
  confirmLabel: "Download anyway",
  copyLabel: "Copy link",
  copied: "Link copied. Open it on a computer to download the Excel tool.",
  /** The page people open on a computer. */
  path: "/about/excel",
};

/** What the workbook's buttons do, shown in the Excel tool section. */
export const excelToolFeatures =
  "Import data files, Update Rankings (offers to save a backup copy first), Restore original rankings (puts back the FY26 data that came with the tool), and Save this list as PDF on Ward View. Start Here shows which data is in use and which count years are loaded, and links to the Data Report (what the last update used and left out, and why) and the File Format Guide (how new files should look).";

/** One line about the tool, for Downloads, the Videos page and the chatbot. */
export const excelToolAbout = `The team’s macro-enabled workbook that reruns the rankings when new counts or crash reports arrive. ${excelToolFeatures} Ward View, Watch List, Citywide Top 20, Yearly Top 20, the full ranking sheets and Help & Glossary show the results. The Data Report shows what the last update used and left out, and the File Format Guide shows how new files should look. Raw data sheets are hidden.`;
