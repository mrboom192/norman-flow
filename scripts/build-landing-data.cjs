// Usage: node scripts/build-landing-data.cjs
// Writes assets/data/derived/landing-segments.json, the compact data behind
// /landing: every road segment except collector roads (City rule), from the
// bundled City files (assets/data/base/norman_flow_rankings.csv for the 119
// ranked segments, norman_segments.geojson for the rest). Values are copied
// as they are. Segments without a usable count get a default LOS E capacity
// from their lane text, so a count added on /landing can rank them.
const fs = require("node:fs");
const path = require("node:path");
const XLSX = require("xlsx");

const root = path.resolve(__dirname, "..");
const base = path.join(root, "assets/data/base");
const csv = XLSX.read(fs.readFileSync(path.join(base, "norman_flow_rankings.csv"), "utf8"), {
  type: "string",
  raw: true,
});
const ranked = XLSX.utils.sheet_to_json(csv.Sheets[csv.SheetNames[0]], { raw: false, defval: "" });
const geo = JSON.parse(fs.readFileSync(path.join(base, "norman_segments.geojson"), "utf8"));
const capacity = JSON.parse(fs.readFileSync(path.join(root, "src/config/capacity.json"), "utf8"));

const wardsOf = (text) =>
  [...String(text).matchAll(/Ward\s*(\d)/g)].map((m) => Number(m[1])).filter((w) => w >= 1 && w <= 8);
const num = (v) => (v === "" || v == null ? undefined : Number(v));

// Default capacity for a segment without a count, from its lane text.
function laneDefault(lanes) {
  const t = String(lanes).toLowerCase();
  const n = Number((t.match(/\d+/) || [])[0]);
  if (/one-way/.test(t) && n) return { facility: `One-way street, ${n} lanes`, capacity: capacity["one-way per lane"].e * n };
  if (n === 2 && /turn/.test(t)) return { facility: "3-lane arterial (2 lanes + center turn lane)", capacity: capacity["3-lane arterial (2 lanes + center turn lane)"].e };
  if (n === 2) return { facility: "2-lane arterial", capacity: capacity["2-lane arterial"].e };
  if (n === 4 && /turn/.test(t)) return { facility: "5-lane arterial (center turn lane)", capacity: capacity["5-lane arterial"].e };
  // Unknown divider: undivided (City default).
  if (n === 4) return { facility: "4-lane arterial (undivided)", capacity: capacity["4-lane arterial, undivided"].e };
  if (n === 6) return { facility: "6-lane arterial (undivided)", capacity: capacity["6-lane arterial, undivided"].e };
  return {};
}

const segments = [];
const seen = new Set();
for (const r of ranked) {
  seen.add(r.key);
  segments.push({
    id: r.key,
    road: r.road,
    from: r.from_street,
    to: r.to_street,
    wards: wardsOf(r.wards),
    miles: num(r.miles),
    volume: num(r.volume),
    capacity: num(r.capacity),
    vc: num(r.vc),
    collisions: num(r.collisions),
    facility: r.facility,
  });
}
for (const f of geo.features) {
  const p = f.properties;
  if (seen.has(p.key) || /collector/i.test(p.status)) continue;
  segments.push({
    id: p.key,
    road: p.road,
    from: p.from_street,
    to: p.to_street,
    wards: wardsOf(p.wards),
    miles: num(p.length_mi),
    ...laneDefault(p.lanes),
    lanes: p.lanes,
  });
}
segments.sort((a, b) => a.id.localeCompare(b.id));
const out = path.join(root, "assets/data/derived/landing-segments.json");
fs.writeFileSync(out, JSON.stringify({ dataDate: "2026-11-24", segments }) + "\n");
console.log(`Wrote ${path.relative(root, out)}: ${segments.length} segments (${ranked.length} ranked)`);
