// The Excel tool file: one copy, the size the app shows, the sheets the app
// describes, and no old setup steps or Excel videos anywhere.
import { expect, it } from "@jest/globals";
import { execSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { answerQuestion } from "../src/analysis/chat";
import { pageLinks } from "../src/analysis/chatLinks";
import {
  excelToolDetails,
  excelToolFile,
  excelToolViewerUrl,
} from "../src/config/excelTool";
import { toolVideos } from "../src/config/toolVideos";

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
  expect(excelToolDetails()).toBe("6.4 MB · last updated Nov 30, 2026");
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
  ])
    expect(visible).toContain(name);
  expect(visible.some((n) => n.startsWith("Raw_"))).toBe(false);
});

it("has no Excel tool videos and no old setup steps", () => {
  expect(toolVideos.filter((v) => v.tool === "excel")).toEqual([]);
  expect(tracked.filter((f) => /\.(mp4|gif|mov|webm)$/i.test(f))).toEqual([
    "assets/videos/colab-walkthrough.mp4",
  ]);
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
  expect(pageLinks("take me to the Excel tool")).toEqual([
    { label: "Open the Excel tool", path: "/about/excel" },
  ]);
  const text = answerQuestion("take me to the Excel tool", null).text;
  expect(text).toContain("Menu → Resources → Excel tool");
  expect(text).toContain("1. Import data files");
  expect(text).toContain("needs Excel on a computer");
  expect(pageLinks("How do I export the rankings?")).toEqual([]);
});
