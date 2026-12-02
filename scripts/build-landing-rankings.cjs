// Usage: node scripts/build-landing-rankings.cjs
// Reads assets/data/downloads/Norman Ward Rankings (24 Lists).xlsx (one sheet
// per ward, each with three lists: V/C, collisions, combined) and writes the
// compact assets/data/derived/landing-rankings.json the /landing page shows.
// Values are copied as they are; nothing is recalculated. Sections and
// columns are found by their titles and headers, not by position.
const fs = require("node:fs");
const path = require("node:path");
const XLSX = require("xlsx");

const root = path.resolve(__dirname, "..");
const file = "Norman Ward Rankings (24 Lists).xlsx";
const source = path.join(root, "assets/data/downloads", file);
const out = path.join(root, "assets/data/derived/landing-rankings.json");
const book = XLSX.read(fs.readFileSync(source));

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const kindOf = (title) => {
  const t = norm(title);
  if (/^\d+ combined/.test(t)) return "combined";
  if (/^\d+ collisions/.test(t)) return "collisions";
  if (/^\d+ traffic volume|v c ratio/.test(t)) return "vc";
  return null;
};
// Header → field, by name.
const fields = {
  rank: "rank",
  road: "road",
  "segment from to": "segment",
  "v c": "vc",
  "daily volume": "volume",
  "los e capacity": "capacity",
  miles: "miles",
  collisions: "collisions",
  "v c rank": "vcRank",
  "collision rank": "collisionRank",
  "combined score": "score",
};

const wards = [];
for (const name of book.SheetNames) {
  const match = /^Ward (\d+)$/.exec(name.trim());
  if (!match) continue;
  const rows = XLSX.utils.sheet_to_json(book.Sheets[name], {
    header: 1,
    defval: "",
    raw: true,
  });
  const ward = { ward: Number(match[1]), summary: String(rows[1]?.[0] ?? "") };
  let kind = null;
  let header = null;
  for (const row of rows.slice(2)) {
    const first = row[0];
    if (typeof first === "string" && kindOf(first)) {
      kind = kindOf(first);
      ward[kind] = [];
      header = null;
      continue;
    }
    if (kind && norm(first) === "rank") {
      header = row.map((h) => fields[norm(h)] ?? null);
      continue;
    }
    if (!kind || !header || first === "") continue;
    const entry = {};
    header.forEach((f, i) => {
      if (f && row[i] !== "") entry[f] = row[i];
    });
    ward[kind].push(entry);
  }
  for (const k of ["vc", "collisions", "combined"])
    if (!ward[k]?.length) throw new Error(`${name}: no ${k} list found`);
  wards.push(ward);
}
wards.sort((a, b) => a.ward - b.ward);
if (wards.length !== 8) throw new Error(`Expected 8 ward sheets, found ${wards.length}`);
fs.writeFileSync(out, JSON.stringify({ source: file, wards }) + "\n");
console.log(
  `Wrote ${path.relative(root, out)}: ${wards.length} wards, ${wards.reduce((n, w) => n + w.vc.length + w.collisions.length + w.combined.length, 0)} rows`,
);
