// The Excel tool file: one copy, the size the app shows, the sheets the app
// describes, and no old setup steps or Excel videos anywhere.
import { expect, it } from "@jest/globals";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { answerQuestion } from "../src/analysis/chat";
import { pageLinks } from "../src/analysis/chatLinks";
import {
  excelToolDetails,
  excelToolFile,
  excelToolViewerUrl,
} from "../src/config/excelTool";

const root = join(__dirname, "..");
const tracked = execSync("git ls-files", { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

it("ships exactly one Excel tool workbook, with the size the app shows", () => {
  const workbooks = tracked.filter(
    (f) =>
      /\.(xlsm|xlsx)$/i.test(f) &&
      !/ACOG FY\d\d\.xlsx$/.test(f) &&
      // Test fixtures aren't shipped with the app.
      !f.startsWith("__tests__/"),
  );
  expect(workbooks).toEqual([excelToolFile.repoPath]);
  expect(statSync(join(root, excelToolFile.repoPath)).size).toBe(
    excelToolFile.bytes,
  );
  expect(excelToolDetails()).toBe("6.4 MB · last updated Dec 3, 2026");
  expect(decodeURIComponent(excelToolViewerUrl)).toContain(
    `raw.githubusercontent.com/mrboom192/norman-flow/main/${excelToolFile.repoPath}?v=${excelToolFile.updated}`,
  );
});

it("has the sheets the app describes, with raw data hidden", () => {
  const book = XLSX.read(readFileSync(join(root, excelToolFile.repoPath)), {
    sheetRows: 1,
  });
  const sheets = book.Workbook!.Sheets!;
  const visible = sheets.filter((s) => !s.Hidden).map((s) => s.name ?? "");
  for (const name of [
    "Start Here",
    "Ward View",
    "Watch List",
    "Citywide Top 20",
    "Yearly Top 20",
    "Combined Rankings",
    "V-C Rankings",
    "Collision Rankings",
    "Segments",
    "Help & Glossary",
    "Data Report",
    "File Format Guide",
  ])
    expect(visible).toContain(name);
  expect(visible.some((n) => n.startsWith("Raw_"))).toBe(false);
});

it("ships only the Excel walkthrough video and no old setup steps", () => {
  // Every other video (the Colab walkthrough, the tool videos list) is gone.
  expect(readdirSync(join(root, "assets/videos"))).toEqual([
    "excel-walkthrough.mp4",
  ]);
  expect(tracked.filter((f) => /colab-walkthrough|toolVideos/.test(f))).toEqual(
    [],
  );
  const src = execSync(
    "git grep -I -n -i -E 'alt\\+f11|normanflow\\.bas|addbuttons' -- src proxy || true",
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  expect(src).toBe("");
});

it("takes people to the Excel tool from the chatbot", () => {
  expect(pageLinks("take me to the Excel tool", "", true)).toEqual([
    { label: "Open the Excel tool", path: "/about/excel" },
  ]);
  const text = answerQuestion("take me to the Excel tool", null, { admin: true }).text;
  expect(text).toContain("Menu → Update data → Excel tool");
  expect(text).toContain("1. Import data files");
  expect(text).toContain("needs Excel on a computer");
  expect(pageLinks("How do I export the rankings?", "", true)).toEqual([
    { label: "Open Rankings", path: "/ranks" },
  ]);
});

it("links Start Here to the Data Report and File Format Guide", () => {
  const book = XLSX.read(readFileSync(join(root, excelToolFile.repoPath)), {
    sheets: ["Start Here", "Data Report", "File Format Guide"],
    cellFormula: true,
    sheetStubs: true,
  });
  const start = book.Sheets["Start Here"];
  expect(start.B32.v).toBe("→  Open Data Report  ·  what was used and left out");
  expect(start.B32.l.Target).toBe("#'Data Report'!A1");
  expect(start.B33.v).toBe("→  Open File Format Guide  ·  how new files should look");
  expect(start.B33.l.Target).toBe("#'File Format Guide'!A1");
  const report = book.Sheets["Data Report"];
  expect(report.C6.f).toBe('COUNTIF(\'Traffic Counts\'!O:O,"Yes")');
  expect(report.C19.f).toBe('COUNTIF(\'Collision Assignments\'!L:L,"Assigned*")');
  expect(book.Sheets["File Format Guide"].B1.v).toBe("File Format Guide");
});

it("the Colab notebook writes the same two sheets and Start Here links", () => {
  const nb = JSON.parse(
    readFileSync(join(root, "assets/data/downloads/Norman_Flow_Rankings_Tool_clean.ipynb"), "utf8"),
  ) as { cells: { source: string[] }[] };
  const code = nb.cells.map((c) => c.source.join("")).find((s) => s.startsWith("%%writefile build_verified.py"))!;
  // GUIDE_SHEETS is written as JSON (also valid Python).
  const start = code.indexOf("GUIDE_SHEETS = ") + "GUIDE_SHEETS = ".length;
  const guide = JSON.parse(code.slice(start, code.indexOf("\n# ======== Data Report", start))) as Record<
    string,
    { cells: [string, string, string][]; merges: string[]; links: [string, string, string][] }
  >;
  const book = XLSX.read(readFileSync(join(root, excelToolFile.repoPath)), {
    sheets: ["Data Report", "File Format Guide"],
    cellFormula: true,
    sheetStubs: true,
  });
  for (const name of ["Data Report", "File Format Guide"]) {
    const sheet = book.Sheets[name];
    const inTool = Object.keys(sheet)
      .filter((ref) => !ref.startsWith("!"))
      .map((ref) => [ref, sheet[ref].f ? `=${sheet[ref].f}` : String(sheet[ref].v ?? "")])
      .sort();
    const inNotebook = guide[name].cells.map(([ref, , value]) => [ref, value]).sort();
    expect(inNotebook).toEqual(inTool);
    expect([...guide[name].merges].sort()).toEqual((sheet["!merges"] ?? []).map((m) => XLSX.utils.encode_range(m)).sort());
  }
  expect(code).toContain("guide_link(sh, 'B32', \"'Data Report'!A1\", 'Open Data Report')");
  expect(code).toContain("guide_link(sh, 'B33', \"'File Format Guide'!A1\", 'Open File Format Guide')");
  expect(code).toContain("'Data Issues', 'Data Report', 'File Format Guide']");
});
