// Wording for Add new data & re-rank (src/app/import.tsx). Uploading the
// City's own files and re-ranking them is the main path; the Excel tool and
// Colab are other options, never required steps.
export const addDataText =
  "Choose a new year of traffic counts, a police crash export, or both, with any file name. The app reads them, matches them to each road segment and re-ranks all 8 wards.";
export const addDataAlso =
  "Also accepts: the Norman Flow Excel tool, Colab’s norman_flow_rankings.csv, and road, ward or crash map files.";
export const addDataSteps = [
  "Choose your new traffic counts or crash data.",
  "Check the preview: what matched, and which ranks change in each ward.",
  "Confirm to re-rank, or Cancel and nothing changes.",
];
