// Usage: node scripts/build-crash-report-summary.cjs <crash workbook> <Accident Reasons.xlsx>
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const XLSX = require("xlsx");

const [reportFile, lookupFile] = process.argv.slice(2);
if (!reportFile || !lookupFile) {
  throw new Error("Pass the crash workbook and the Accident Reasons workbook.");
}

function readSheet(file, sheet) {
  const workbook = XLSX.readFile(file, { sheets: sheet });
  if (!workbook.Sheets[sheet]) throw new Error(`Missing sheet: ${sheet}`);
  return XLSX.utils.sheet_to_json(workbook.Sheets[sheet]);
}

const root = path.resolve(__dirname, "..");
const crashFile = fs.readFileSync(
  path.join(root, "assets/data/base/norman_crash_points.geojson"),
);
const { features } = JSON.parse(crashFile);
const reports = readSheet(reportFile, "Base_Data");
const descriptions = new Map(
  readSheet(lookupFile, "vsCodeBook").map(({ EntryID, Description }) => [
    String(EntryID).trim(),
    String(Description ?? "").trim(),
  ]),
);

const unique = new Map();
for (const row of reports) {
  const id = String(row.AccidentNumber ?? "").trim();
  if (id && !unique.has(id)) unique.set(id, row);
}

const intersectionSplit = { atIntersection: 0, alongRoad: 0, total: 0 };
for (const { properties } of features) {
  if (!properties.segment || !properties.on_study_segment) continue;
  const report = unique.get(String(properties.accident).trim());
  switch (report?.From_At) {
    case "At":
      intersectionSplit.atIntersection++;
      break;
    case "From":
      intersectionSplit.alongRoad++;
      break;
    default:
      throw new Error(
        `Missing or invalid From_At for report ${properties.accident}`,
      );
  }
  intersectionSplit.total++;
}

const citywide = [...unique.values()].filter(
  ({ Year }) => Year >= 2016 && Year <= 2026,
);
const counts = new Map();
for (const { CauseCode } of citywide) {
  const description = descriptions.get(String(CauseCode ?? "").trim());
  if (description && description !== "N/A")
    counts.set(description, (counts.get(description) ?? 0) + 1);
}
if (!counts.size) throw new Error("No reported factors matched the lookup.");

const factors = [...counts]
  .sort(
    ([a, countA], [b, countB]) =>
      countB - countA || a.localeCompare(b, "en-US"),
  )
  .slice(0, 10)
  .map(([label, value]) => ({ label, value }));
const output = {
  crashPointsSha256: createHash("sha256").update(crashFile).digest("hex"),
  intersectionSplit,
  citywideReportCount: citywide.length,
  factors,
};
fs.writeFileSync(
  path.join(root, "assets/data/derived/crash-report-summary.json"),
  JSON.stringify(output, null, 2) + "\n",
);
