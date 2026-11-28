/**
 * Builds assets/data/derived/crash-locations.json: for every study segment,
 * how many of the crashes placed on it are at an intersection and how many are
 * along the road between intersections.
 *
 * Usage:
 *   node scripts/build-crash-locations.cjs path/to/norman_centerline_lanes.geojson
 *
 * Inputs
 *   - assets/data/base/norman_crash_points.geojson (bundled; its sha256 is
 *     recorded so the app only shows this split for the matching crash file)
 *   - the City's Street Centerlines layer (City of Norman Open Data, renamed
 *     norman_centerline_lanes.geojson). Not bundled: 4.7 MB, only needed here.
 *
 * Rule (stated in the app): a crash is "at an intersection" when its point is
 * within THRESHOLD_M of the cross street named in the police report, using the
 * City centerline for that street. Otherwise it is "along the road". When the
 * cross street isn't in the centerline file (ramps, misspellings), it is
 * "location type unknown". The City's own At/From code isn't in the app files,
 * so this is measured from the crash location, not copied from the report.
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const THRESHOLD_M = 15;
const root = path.resolve(__dirname, "..");
const crashFile = path.join(
  root,
  "assets/data/base/norman_crash_points.geojson",
);
const outFile = path.join(root, "assets/data/derived/crash-locations.json");

const centerlinePath = process.argv[2];
if (!centerlinePath) {
  console.error("Pass the path to norman_centerline_lanes.geojson.");
  process.exit(1);
}

const clean = (name) =>
  String(name ?? "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
const withoutDirection = (name) =>
  clean(name).replace(/^(N|S|E|W|NE|NW|SE|SW) /, "");

// Street name -> list of polylines ([lon, lat] points).
const exact = new Map();
const loose = new Map();
const add = (map, key, line) => {
  if (!key) return;
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(line);
};
const centerline = JSON.parse(fs.readFileSync(centerlinePath, "utf8"));
for (const f of centerline.features) {
  const g = f.geometry;
  if (!g) continue;
  const lines = g.type === "LineString" ? [g.coordinates] : g.coordinates;
  for (const line of lines) {
    add(exact, clean(f.properties.CVSTNAME), line);
    add(loose, withoutDirection(f.properties.CVSTNAME), line);
  }
}

// Local flat projection around Norman (metres).
const LAT0 = 35.22;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 110540;
function distanceToSegment(p, a, b) {
  const ax = (a[0] - p[0]) * KX,
    ay = (a[1] - p[1]) * KY,
    bx = (b[0] - p[0]) * KX,
    by = (b[1] - p[1]) * KY;
  const dx = bx - ax,
    dy = by - ay,
    len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
function distanceToStreet(p, lines) {
  let best = Infinity;
  for (const line of lines)
    for (let i = 1; i < line.length; i++)
      best = Math.min(best, distanceToSegment(p, line[i - 1], line[i]));
  return best;
}

const crashBytes = fs.readFileSync(crashFile);
const crashes = JSON.parse(crashBytes.toString("utf8")).features;
const segments = {};
let at = 0,
  along = 0,
  unknown = 0;
for (const f of crashes) {
  const { segment, cross_street: cross } = f.properties;
  if (!segment) continue;
  const lines = exact.get(clean(cross)) ?? loose.get(withoutDirection(cross));
  const row = (segments[segment] ??= [0, 0, 0]);
  if (!lines) {
    row[2]++;
    unknown++;
  } else if (distanceToStreet(f.geometry.coordinates, lines) <= THRESHOLD_M) {
    row[0]++;
    at++;
  } else {
    row[1]++;
    along++;
  }
}

const output = {
  about:
    "Crashes placed on each study segment, split by location: [at an intersection, along the road, location type unknown]. Built by scripts/build-crash-locations.cjs.",
  thresholdMeters: THRESHOLD_M,
  crashPointsSha256: crypto
    .createHash("sha256")
    .update(crashBytes)
    .digest("hex"),
  centerline: `${path.basename(centerlinePath)} (${centerline.features.length} records, City of Norman Open Data)`,
  totals: { atIntersection: at, alongRoad: along, unknown },
  segments: Object.fromEntries(
    Object.entries(segments).sort(([a], [b]) => a.localeCompare(b)),
  ),
};
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(output, null, 1) + "\n");
console.log(
  `Wrote ${path.relative(root, outFile)}: ${at} at an intersection, ${along} along the road, ${unknown} unknown (${Object.keys(segments).length} segments).`,
);
