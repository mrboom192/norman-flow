// Rankings "Download as PDF": one page, the list's values unchanged.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { rankSegments, tiedRanks } from "../src/analysis/rankings";
import type { Results } from "../src/analysis/types";
import { fit, textWidth } from "../src/services/pdf";
import { rankingsPdf } from "../src/services/rankingsPdf";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));

let results: Results;
beforeAll(async () => {
  const files = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({
        name,
        bytes: new Uint8Array(
          readFileSync(join(__dirname, "../assets/data/base", name)),
        ),
      })),
      source: "base" as const,
    })),
  );
  results = runPipeline(combine(files));
});
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

it("writes a one-page PDF with the title, table, date and team line", () => {
  const rows = results.wards[1].collisions;
  const bytes = rankingsPdf({
    kind: "collisions",
    scope: "Ward 1",
    rows,
    ties: tiedRanks(results.wards[1]).collisions,
    dataset: "Current rankings · City of Norman data through FY26",
    view: "Sorted by final rank, lowest to highest",
    date: new Date("2026-11-29T12:00:00"),
  });
  const pdf = text(bytes);
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, bytes);
  expect(pdf.startsWith("%PDF-1.4")).toBe(true);
  expect(pdf).toContain("/Count 1");
  expect(pdf).toContain("(Collisions \xB7 Ward 1)");
  expect(pdf).toContain("Norman Flow \xB7 MIS 3213 Group #5");
  expect(pdf).toContain("(November 29, 2026)");
  for (const label of [
    "Rank",
    "Road segment",
    "V/C",
    "Collisions",
    "Traffic/day",
    "Score",
  ])
    expect(pdf).toContain(`(${label})`);
  // Every ward 1 row, with its published collision count.
  for (const s of rows)
    expect(pdf).toContain(`(${s.collisions!.toLocaleString("en-US")})`);
  // The xref offsets point at each object.
  const xref = Number(pdf.match(/startxref\n(\d+)/)![1]);
  expect(pdf.slice(xref, xref + 4)).toBe("xref");
  const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map(
    (m) => Number(m[1]),
  );
  offsets.forEach((o, i) => {
    const head = `${i + 1} 0 obj`;
    expect(pdf.slice(o, o + head.length)).toBe(head);
  });
});

it("keeps to one page when the list is long", () => {
  const city = rankSegments(results.segments).vc;
  const pdf = text(
    rankingsPdf({
      kind: "vc",
      scope: "Citywide",
      rows: city,
      ties: new Set(),
      dataset: "",
      view: "",
    }),
  );
  expect(pdf).toContain("/Count 1");
  expect(pdf).toMatch(/Showing \d+ of 119 segments to fit one page/);
});

it("measures and shortens text to fit a column", () => {
  expect(textWidth("ii", 10)).toBeCloseTo(4.44);
  const s = fit("12th Ave NE/SE (Alameda St – Robinson St)", 80, 8.5);
  expect(s.endsWith("…")).toBe(true);
  expect(textWidth(s, 8.5)).toBeLessThanOrEqual(80);
});
