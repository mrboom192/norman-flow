// Usage: node scripts/build-yearly-rankings.cjs
// Reads assets/data/downloads/yearly_rankings.csv (our Power BI export: each
// count year ranked citywide on its own) and writes the compact
// assets/data/derived/yearly-rankings.json the Year by year page imports.
// Values are copied as they are; nothing is recalculated.
const fs = require("node:fs");
const path = require("node:path");
const XLSX = require("xlsx");

const root = path.resolve(__dirname, "..");
const source = path.join(root, "assets/data/downloads/yearly_rankings.csv");
const sheet = XLSX.read(fs.readFileSync(source, "utf8"), {
  type: "string",
  raw: true,
}).Sheets.Sheet1;
const rows = XLSX.utils.sheet_to_json(sheet, { raw: false, defval: "" });

const required = [
  "fiscal_year",
  "year_num",
  "segment_id",
  "road",
  "from_street",
  "to_street",
  "wards",
  "volume",
  "capacity",
  "vc",
  "collisions",
  "crash_window",
  "segments_counted",
  "vc_rank",
  "collision_rank",
  "combined_score",
  "combined_rank",
];
const missing = required.filter((k) => !(k in rows[0]));
if (missing.length) throw new Error(`Missing columns: ${missing.join(", ")}`);

const num = (v) => {
  const n = Number(String(v).replace(/,/g, ""));
  if (!Number.isFinite(n)) throw new Error(`Not a number: ${v}`);
  return n;
};
const years = new Map();
for (const r of rows) {
  const fy = r.fiscal_year;
  if (!years.has(fy))
    years.set(fy, {
      fiscalYear: fy,
      year: num(r.year_num),
      crashWindow: r.crash_window,
      segmentsCounted: num(r.segments_counted),
      rows: [],
    });
  years.get(fy).rows.push({
    id: r.segment_id,
    road: r.road,
    from: r.from_street,
    to: r.to_street,
    wards: String(r.wards)
      .split(",")
      .map((w) => Number(w.replace(/\D/g, "")))
      .filter(Boolean),
    volume: num(r.volume),
    capacity: num(r.capacity),
    vc: num(r.vc),
    collisions: num(r.collisions),
    vcRank: num(r.vc_rank),
    collisionRank: num(r.collision_rank),
    score: num(r.combined_score),
    rank: num(r.combined_rank),
  });
}
const out = [...years.values()]
  .sort((a, b) => a.year - b.year)
  .map((y) => ({
    ...y,
    // Combined order: rank, then higher V/C first within a tie.
    rows: y.rows.sort((a, b) => a.rank - b.rank || b.vc - a.vc),
  }));
fs.writeFileSync(
  path.join(root, "assets/data/derived/yearly-rankings.json"),
  JSON.stringify({ source: "yearly_rankings.csv", years: out }, null, 1) + "\n",
);
console.log(
  out.map((y) => `${y.fiscalYear}: ${y.rows.length} segments`).join("\n"),
);
