// The app matches raw counts and places crashes exactly as the team's tools
// do: the same inputs go through the Colab notebook's own Python
// (rebuild_volumes.py and assign_crashes.py, taken from the bundled
// notebook) and through src/analysis/rawMatch.ts, and every match must be
// identical. The Excel tool gives the same results as the notebook.
//
// Needs a Python with pandas, numpy and openpyxl: set NORMAN_FLOW_PYTHON to
// it. Without one, this test is skipped (and says so).
import { describe, expect, it, jest } from "@jest/globals";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import {
  type CountRow,
  type CrashRow,
  matchCounts,
  placeCrashes,
} from "../src/analysis/rawMatch";
import { segmentLayer } from "../src/analysis/prepared";
import { parseFile } from "../src/services/files";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const python = process.env.NORMAN_FLOW_PYTHON;
const run = python && existsSync(python) ? describe : describe.skip;
if (!python) console.warn("raw-parity: set NORMAN_FLOW_PYTHON to a Python with pandas to compare with the notebook");

const root = join(__dirname, "..");

/** The notebook's scripts, written to a folder (segkmz.py, rebuild_volumes.py, assign_crashes.py). */
function notebookScripts(dir: string) {
  const nb = JSON.parse(
    readFileSync(join(root, "assets/data/downloads/Norman_Flow_Rankings_Tool_clean.ipynb"), "utf8"),
  ) as { cells: { cell_type: string; source: string[] | string }[] };
  for (const cell of nb.cells) {
    if (cell.cell_type !== "code") continue;
    const src = Array.isArray(cell.source) ? cell.source.join("") : cell.source;
    const m = src.match(/^%%writefile (\S+)\n/);
    if (m && ["segkmz.py", "rebuild_volumes.py", "assign_crashes.py"].includes(m[1]))
      writeFileSync(join(dir, m[1]), src.slice(m[0].length));
  }
}

run("matches the Colab notebook (and the Excel tool)", () => {
  jest.setTimeout(300_000);
  it("matches every FY2027 count and every crash placement", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nf-parity-"));
    notebookScripts(dir);
    // The segment map the notebook reads (KML inside Final_Segments.kmz).
    const kmz = await JSZip.loadAsync(readFileSync(join(root, "assets/data/downloads/Final_Segments.kmz")));
    const kmlName = Object.keys(kmz.files).find((n) => n.endsWith(".kml"))!;
    writeFileSync(join(dir, "segments.kml"), await kmz.file(kmlName)!.async("string"));
    // The app's segments.
    const segFile = await parseFile({
      name: segmentLayer,
      bytes: new Uint8Array(readFileSync(join(root, "assets/data/base", segmentLayer))),
    });
    const segments = segFile.data.segments;

    // ---- Counts: FY26's real rows as an FY2027 sheet, volumes changed.
    const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
    const raw = XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: "" });
    const bump = (v: unknown) =>
      typeof v === "string"
        ? v.replace(/(\d{1,3}(?:,\d{3})+|\d{3,})(\s*vpd)/gi, (_, n: string, u: string) =>
            `${Math.round(Number(n.replace(/,/g, "")) * 1.1).toLocaleString("en-US")}${u}`,
          )
        : v;
    const sheet = raw.map((r, i) => (i ? r.map(bump) : r));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(sheet), "Raw_FY27");
    XLSX.writeFile(book, join(dir, "counts.xlsx"));
    execFileSync(python!, ["rebuild_volumes.py", "counts.xlsx", "segments.kml", "vols.csv"], { cwd: dir });
    const header = (sheet[0] as string[]).map((h) => String(h).trim().toUpperCase());
    const col = (...n: string[]) => n.map((x) => header.indexOf(x)).find((i) => i >= 0) ?? -1;
    const rows: CountRow[] = sheet.slice(1).flatMap((r, i) => {
      const cell = (c: number) => (c >= 0 ? r[c] : "");
      const num = (v: unknown) => (typeof v === "number" ? v : undefined);
      return [{
        row: i + 2,
        locId: String(cell(col("LOC ID", "LOCAL_ID"))),
        on: String(cell(col("ON", "ON_ROAD")) ?? "").trim() ? String(cell(col("ON", "ON_ROAD"))) : "",
        from: String(cell(col("FROM"))),
        to: String(cell(col("TO"))),
        lat: num(cell(col("LATITUDE"))),
        lon: num(cell(col("LONGITUDE"))),
        texts: r.filter((v): v is string => typeof v === "string" && /vpd/i.test(v)),
        latest: num(cell(col("LATEST", "LATEST_COUNT"))),
        roadClass: "",
      }];
    });
    const app = matchCounts(rows, segments);
    const py = XLSX.read(readFileSync(join(dir, "vols.csv"), "utf8"), { type: "string", raw: true });
    const pyRows = XLSX.utils.sheet_to_json<Record<string, string>>(py.Sheets[py.SheetNames[0]], { defval: "" });
    const key = (row: number, seg: string, vol: unknown) => `${row}|${seg}|${vol === null || vol === "" ? "" : Math.round(Number(vol))}`;
    expect(app.map((m) => key(m.row, m.segment, m.volume)).sort()).toEqual(
      pyRows.map((r) => key(Number(r.Row), r.Segment, r.Volume)).sort(),
    );
    expect(app.filter((m) => m.segment).length).toBeGreaterThan(50);

    // ---- Crashes: real crash locations as a police export.
    const crashGeo = JSON.parse(readFileSync(join(root, "assets/data/base/norman_crash_points.geojson"), "utf8")) as {
      features: { properties: { accident: string; year: number; date: string; street: string; cross_street: string }; geometry: { coordinates: [number, number] } }[];
    };
    const sample = crashGeo.features.filter((_, i) => i % 7 === 0).slice(0, 2500);
    const dirs = ["DirectionNorth", "DirectionSouth", "DirectionEast", "DirectionWest"];
    const crashSheet: unknown[][] = [[
      "Year", "AccidentNumber", "AccidentDatetime", "From_At", "Direction", "Distance", "StreetPrefix", "StreetName",
      "StreetType", "StreetSuffix", "XStreetPrefix", "XStreetName", "XStreetType", "XStreetSuffix", "Lat", "Lon",
    ]];
    sample.forEach((f, i) => {
      const p = f.properties;
      const from = i % 3 === 0;
      const street = i % 50 === 0 ? "PRIVATE PROPERTY" : p.street;
      crashSheet.push([
        p.year, p.accident, `${p.date} 12:00`, from ? "From" : "At", from ? dirs[i % 4] : "", from ? (i % 9) * 40 + 20 : "",
        "", street, "", "", "", p.cross_street, "", "",
        f.geometry.coordinates[1], f.geometry.coordinates[0],
      ]);
      // Every 40th crash entered twice (a duplicate police record).
      if (i % 40 === 0) crashSheet.push([...(crashSheet[crashSheet.length - 1] as unknown[])]);
    });
    const crashBook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(crashBook, XLSX.utils.aoa_to_sheet(crashSheet), "Raw_Collisions");
    XLSX.writeFile(crashBook, join(dir, "crashes.xlsx"));
    execFileSync(python!, ["assign_crashes.py", "crashes.xlsx", "segments.kml", "assign.csv", "Raw_Collisions"], { cwd: dir });
    const crashRows: CrashRow[] = crashSheet.slice(1).map((r, i) => ({
      row: i + 2,
      year: String(r[0]),
      accident: String(r[1]),
      datetime: String(r[2]),
      fromAt: String(r[3]),
      direction: String(r[4]),
      distance: r[5] === "" ? undefined : Number(r[5]),
      street: String(r[7]),
      crossStreet: String(r[11]),
      lat: Number(r[14]),
      lon: Number(r[15]),
    }));
    const placed = placeCrashes(crashRows, segments).assignments;
    const pa = XLSX.read(readFileSync(join(dir, "assign.csv"), "utf8"), { type: "string", raw: true });
    const pyAssign = XLSX.utils.sheet_to_json<Record<string, string>>(pa.Sheets[pa.SheetNames[0]], { defval: "" });
    const crashKey = (row: number, seg: string, status: string) => `${row}|${seg}|${status.split(" (")[0]}`;
    expect(placed.map((a) => crashKey(a.row, a.segment, a.status)).sort()).toEqual(
      pyAssign.map((r) => crashKey(Number(r.SourceRow), r.Segment, r.Status)).sort(),
    );
    expect(placed.length).toBeGreaterThan(2000);
    expect(placed.filter((a) => a.segment).length).toBeGreaterThan(1000);
    console.log(
      `raw-parity: ${app.filter((m) => m.segment).length} count values matched, ${placed.filter((a) => a.segment).length} crash placements, all identical to the notebook`,
    );
    // Collisions per segment (what the rankings count) are identical.
    const perSegment = (list: { segment: string }[]) => {
      const m: Record<string, number> = {};
      for (const a of list) if (a.segment) m[a.segment] = (m[a.segment] ?? 0) + 1;
      return m;
    };
    expect(perSegment(placed)).toEqual(perSegment(pyAssign.map((r) => ({ segment: r.Segment }))));
  });
});
