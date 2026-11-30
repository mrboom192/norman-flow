// Police-recorded crash details for the bundled crash points: the hour on the
// report (AccidentDatetime) and whether the report codes the crash "At" an
// intersection or "From" one (along the road).
//
// Usage: node scripts/build-crash-details.cjs <crash workbook>
//
// The crash workbook is the City's collision file, or the Excel tool (its
// hidden Orig_Collisions / Raw_Collisions sheet), with AccidentNumber,
// AccidentDatetime and From_At. Writes assets/data/derived/crash-details.json:
// accident number → code, where code = (hour + 1) * 3 + place, hour 0–23
// (hour + 1 = 0 when the report has no time) and place 0 unknown, 1 "At",
// 2 "From". Day of week, month and year come from the crash points' dates.
// Rerun when the crash points or the crash workbook change.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const XLSX = require("xlsx");

const [reportFile] = process.argv.slice(2);
if (!reportFile) throw new Error("Pass the crash workbook.");

const names = ["Base_Data", "Raw_Collisions", "Orig_Collisions"];
const workbook = XLSX.readFile(reportFile, { sheets: names });
const sheet = names.find((n) => workbook.Sheets[n]);
if (!sheet) throw new Error(`None of these sheets found: ${names.join(", ")}`);
const reports = new Map();
for (const row of XLSX.utils.sheet_to_json(workbook.Sheets[sheet])) {
  const id = String(row.AccidentNumber ?? "").trim();
  if (id && !reports.has(id)) reports.set(id, row);
}

/** The hour (0–23) on the report, or undefined. */
function hourOf(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const minutes = Math.round((value % 1) * 24 * 60);
    return Math.floor(minutes / 60) % 24;
  }
  const match = String(value ?? "").match(/(\d{1,2}):(\d{2})/);
  if (!match) return undefined;
  let hour = Number(match[1]);
  if (/pm/i.test(String(value)) && hour < 12) hour += 12;
  if (/am/i.test(String(value)) && hour === 12) hour = 0;
  return hour < 24 ? hour : undefined;
}

const root = path.resolve(__dirname, "..");
const crashFile = fs.readFileSync(
  path.join(root, "assets/data/base/norman_crash_points.geojson"),
);
const { features } = JSON.parse(crashFile);
const details = {};
let missingReport = 0,
  noTime = 0,
  noPlace = 0;
for (const { properties } of features) {
  const id = String(properties.accident).trim();
  const report = reports.get(id);
  if (!report) {
    missingReport++;
    continue;
  }
  const hour = hourOf(report.AccidentDatetime);
  const fromAt = String(report.From_At ?? "").trim().toLowerCase();
  const place = fromAt === "at" ? 1 : fromAt === "from" ? 2 : 0;
  if (hour === undefined) noTime++;
  if (!place) noPlace++;
  details[id] = ((hour ?? -1) + 1) * 3 + place;
}

const output = {
  source: `${path.basename(reportFile)} (${sheet}: AccidentDatetime, From_At)`,
  crashPointsSha256: createHash("sha256").update(crashFile).digest("hex"),
  crashPoints: features.length,
  withReport: Object.keys(details).length,
  missingReport,
  noTime,
  noPlace,
  details,
};
fs.writeFileSync(
  path.join(root, "assets/data/derived/crash-details.json"),
  JSON.stringify(output),
);
console.log(
  `${output.withReport} of ${features.length} crashes have a report; ${noTime} without a time, ${noPlace} without At/From, ${missingReport} without a report.`,
);
