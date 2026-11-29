// Year by year: values come unchanged from yearly_rankings.csv.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import {
  rankingYears,
  yearLeaders,
  yearTies,
  yearTopTen,
} from "../src/analysis/yearly";

const csv = XLSX.utils.sheet_to_json<Record<string, string>>(
  XLSX.read(
    readFileSync(
      join(__dirname, "../assets/data/downloads/yearly_rankings.csv"),
      "utf8",
    ),
    { type: "string", raw: true },
  ).Sheets.Sheet1,
  { raw: false },
);

it("has the five count years with every row from the CSV", () => {
  expect(rankingYears.map((y) => y.fiscalYear)).toEqual([
    "FY19",
    "FY21",
    "FY23",
    "FY25",
    "FY26",
  ]);
  expect(rankingYears.reduce((n, y) => n + y.rows.length, 0)).toBe(csv.length);
  for (const r of csv) {
    const row = rankingYears
      .find((y) => y.fiscalYear === r.fiscal_year)!
      .rows.find((x) => x.id === r.segment_id)!;
    expect([row.vc, row.collisions, row.rank, row.score]).toEqual([
      Number(r.vc),
      Number(r.collisions),
      Number(r.combined_rank),
      Number(r.combined_score),
    ]);
    expect(row.score).toBe(row.vcRank + row.collisionRank);
  }
});

it("names the #1 combined segment each year, both when tied", () => {
  const leaders = Object.fromEntries(
    rankingYears.map((y) => [y.fiscalYear, yearLeaders(y).map((r) => r.id)]),
  );
  expect(leaders).toEqual({
    FY19: ["12TH AVE NE/SE | 04"],
    FY21: ["ROBINSON ST | 05", "12TH AVE NE/SE | 04"],
    FY23: ["12TH AVE NE/SE | 03"],
    FY25: ["LINDSEY ST | 03"],
    FY26: ["12TH AVE NE/SE | 04"],
  });
  const fy21 = rankingYears.find((y) => y.fiscalYear === "FY21")!;
  expect(yearTies(fy21).has(1)).toBe(true);
});

it("shows each year's top 10, including ties at 10th", () => {
  for (const y of rankingYears) {
    const top = yearTopTen(y);
    expect(top.length).toBeGreaterThanOrEqual(10);
    expect(top.every((r) => r.rank <= 10)).toBe(true);
    expect(y.rows.filter((r) => r.rank <= 10)).toHaveLength(top.length);
  }
});
