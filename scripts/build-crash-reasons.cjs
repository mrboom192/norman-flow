// Police-recorded crash reasons for the bundled crash points.
//
// Usage: node scripts/build-crash-reasons.cjs <crash workbook> <Accident Reasons.xlsx>
//
// The crash workbook is the City's collision file (sheet Base_Data or
// Raw_Collisions, with AccidentNumber and CauseCode). Each crash's CauseCode
// is matched to vsCodeBook.EntryID where SetID = 2082, and EntryValue is the
// reason label, exactly as recorded (no merging or renaming). Writes
// assets/data/derived/crash-reasons.json. Rerun when either file changes.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const XLSX = require("xlsx");

const [reportFile, lookupFile] = process.argv.slice(2);
if (!reportFile || !lookupFile)
  throw new Error("Pass the crash workbook and the Accident Reasons workbook.");

function readFirstSheet(file, names) {
  const workbook = XLSX.readFile(file, { sheets: names });
  const name = names.find((n) => workbook.Sheets[n]);
  if (!name) throw new Error(`None of these sheets found: ${names.join(", ")}`);
  return XLSX.utils.sheet_to_json(workbook.Sheets[name]);
}

const reasonSet = 2082;
const labels = new Map(
  readFirstSheet(lookupFile, ["vsCodeBook"])
    .filter((row) => Number(row.SetID) === reasonSet)
    .map((row) => [String(row.EntryID).trim(), String(row.EntryValue ?? "")]),
);
if (!labels.size)
  throw new Error(`No vsCodeBook rows with SetID ${reasonSet}.`);

const reports = new Map();
for (const row of readFirstSheet(reportFile, ["Base_Data", "Raw_Collisions"])) {
  const id = String(row.AccidentNumber ?? "").trim();
  if (id && !reports.has(id)) reports.set(id, row);
}

const root = path.resolve(__dirname, "..");
const crashFile = fs.readFileSync(
  path.join(root, "assets/data/base/norman_crash_points.geojson"),
);
const { features } = JSON.parse(crashFile);

const labelList = [];
const labelIndex = new Map();
const reasons = {};
const blankIds = [];
let blank = 0,
  unmatched = 0,
  missingReport = 0;
for (const { properties } of features) {
  const id = String(properties.accident).trim();
  const report = reports.get(id);
  if (!report) {
    missingReport++;
    continue;
  }
  const code = String(report.CauseCode ?? "").trim();
  if (!code) {
    blank++;
    blankIds.push(id);
    continue;
  }
  const label = labels.get(code);
  if (label === undefined) {
    unmatched++;
    continue;
  }
  if (!labelIndex.has(label)) {
    labelIndex.set(label, labelList.length);
    labelList.push(label);
  }
  reasons[id] = labelIndex.get(label);
}

const output = {
  source: `${path.basename(lookupFile)} (vsCodeBook, SetID ${reasonSet}, EntryValue)`,
  crashPointsSha256: createHash("sha256").update(crashFile).digest("hex"),
  crashPoints: features.length,
  matched: Object.keys(reasons).length,
  blankCauseCode: blank,
  unmatchedCauseCode: unmatched,
  missingReport,
  labels: labelList,
  reasons,
  /** Crashes whose report has no CauseCode. */
  blank: blankIds,
};
const out = path.join(root, "assets/data/derived/crash-reasons.json");
fs.writeFileSync(out, JSON.stringify(output));
console.log(
  `${output.matched} of ${features.length} crashes matched; ${blank} blank, ${unmatched} unmatched code, ${missingReport} without a report. ${labelList.length} labels.`,
);
