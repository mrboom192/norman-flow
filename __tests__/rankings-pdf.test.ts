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

it("writes the title, ward, ranking, data date, table, ties and page footer", () => {
  const rows = results.wards[1].collisions;
  const bytes = rankingsPdf({
    kind: "collisions",
    scope: "Ward 1",
    rows,
    ties: tiedRanks(results.wards[1]).collisions,
    dataDate: "FY26 data · Updated Nov 24, 2026",
    view: "Sorted by final rank, lowest to highest",
  });
  const pdf = text(bytes);
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, bytes);
  expect(pdf.startsWith("%PDF-1.4")).toBe(true);
  expect(pdf).toContain("/Count 1");
  expect(pdf).toContain("(Norman Flow)");
  expect(pdf).toContain("(Ward 1 \xB7 Collisions ranking)");
  expect(pdf).toContain("(FY26 data \xB7 Updated Nov 24, 2026)");
  expect(pdf).toContain("(Page 1 of 1)");
  for (const label of [
    "Rank",
    "Road",
    "From \x96 To",
    "V/C",
    "Crashes",
    "Combined",
    "Status",
  ])
    expect(pdf).toContain(`(${label})`);
  // Every ward 1 row, its published collision count, and ties marked.
  for (const s of rows)
    expect(pdf).toContain(`(${s.collisions!.toLocaleString("en-US")})`);
  // PDF text escapes parentheses: "(#5 \(tie\))".
  expect(pdf).toMatch(/#\d+ \\\(tie\\\)/);
  expect(pdf).toMatch(/\((Room to spare|Watch list|Over capacity)\)/);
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

it("runs onto more pages for a long list, with Page X of Y on each", () => {
  const city = rankSegments(results.segments).vc;
  const pdf = text(
    rankingsPdf({
      kind: "vc",
      scope: "Citywide",
      rows: city,
      ties: new Set(),
      dataDate: "FY26 data · Updated Nov 24, 2026",
      view: "",
    }),
  );
  const pages = Number(pdf.match(/\/Count (\d+)/)![1]);
  expect(pages).toBeGreaterThan(1);
  for (let p = 1; p <= pages; p++)
    expect(pdf).toContain(`(Page ${p} of ${pages})`);
  expect(pdf).toContain(
    "(119 segments. Combined = V/C rank + collision rank, lowest first; ties share a rank.)",
  );
});

it("measures and shortens text to fit a column", () => {
  expect(textWidth("ii", 10)).toBeCloseTo(4.44);
  const s = fit("12th Ave NE/SE (Alameda St – Robinson St)", 80, 8.5);
  expect(s.endsWith("…")).toBe(true);
  expect(textWidth(s, 8.5)).toBeLessThanOrEqual(80);
});
