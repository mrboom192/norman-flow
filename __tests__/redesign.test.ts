// Redesign: Home's top tiles and coverage donut are counted from the loaded
// results, and the new colors keep text at 4.5:1.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homeStats, splitPercent } from "../src/analysis/homeStats";
import { buildTheme } from "../src/theme";
import { appColors, defaultPrimary, luminance } from "../src/theme/palette";
import { dataChipText } from "../src/services/dataset";
import { fonts } from "../src/theme/fonts";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const bytes = (name: string) =>
  new Uint8Array(readFileSync(join(__dirname, "../assets/data/base", name)));
let results: Results;
beforeAll(async () => {
  const files = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: bytes(name) })),
      source: "base" as const,
    })),
  );
  results = runPipeline(combine(files));
});

it("counts Home's tiles and the donut from the bundled results", () => {
  const s = homeStats(results);
  expect(s.ranked).toBe(119);
  expect(s.overCapacity).toBe(1);
  expect(s.watchList).toBe(5);
  expect(s.segments).toBe(383);
  expect(splitPercent(s.counted, s.segments)).toEqual([37, 63]);
  expect(homeStats(null)).toMatchObject({ ranked: 0, segments: 0 });
});

const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it("keeps the new colors at 4.5:1 for text, light and dark", () => {
  for (const dark of [false, true]) {
    const t = buildTheme(defaultPrimary, false, dark);
    // Navy's accent is periwinkle with navy text; gold stays for meaning
    // only (the Watch list pill and the #1 badge).
    expect(t.primary).toBe("#B9C2F2");
    expect(t.onPrimary).toBe("#263577");
    expect(t.pillWatch).not.toBe(t.primary);
    expect(t.medals[0]).toBe("#F2C230");
    expect(ratio(t.onPrimary, t.primary)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5);
    // Tab bar labels on the navy.
    expect(ratio(t.onHeader, t.header)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t.onHeaderMuted, t.header)).toBeGreaterThanOrEqual(4.5);
    // Status pills.
    for (const [fill, text] of [
      [t.pillOver, t.onPillOver],
      [t.pillWatch, t.onPillWatch],
      [t.pillRoom, t.onPillRoom],
    ])
      expect(ratio(text, fill)).toBeGreaterThanOrEqual(4.5);
    // Text on the page, white cards, lavender tints and icon tiles.
    for (const bg of [t.background, t.surface, t.dataSurface, t.tileTint])
      for (const fg of [t.ink, t.muted])
        expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t.onTileTint, t.tileTint)).toBeGreaterThanOrEqual(4.5);
    if (!dark)
      for (const tile of Object.values(t.tileColors))
        expect(ratio(t.ink, tile)).toBeGreaterThanOrEqual(4.5);
    // Selected outlines read at 3:1 on cards.
    expect(ratio(t.primaryOutline, t.surface)).toBeGreaterThanOrEqual(3);
  }
});

it("keeps selected outlines visible for every app color", () => {
  for (const [, color] of appColors) {
    const t = buildTheme(color, false, false);
    expect(ratio(t.primaryOutline, t.surface)).toBeGreaterThanOrEqual(3);
  }
});

it("uses Nunito for headings and never all caps", () => {
  expect(fonts.heading).toMatch(/^Nunito_/);
  expect(fonts.body).toBe("Inter_400Regular");
  const caps = execSync(
    "git grep -n -E 'textTransform|text-transform|\\{[a-z.]+\\.toUpperCase\\(\\)\\}' -- src || true",
    { cwd: join(__dirname, ".."), encoding: "utf8" },
  );
  expect(caps).toBe("");
  // No JSX text written in capitals (labels like "TEXT PREVIEW").
  const shouty = execSync(
    "git grep -n -E '^\\s+[A-Z][A-Z0-9 ·/&]{4,}$' -- 'src/*.tsx' || true",
    { cwd: join(__dirname, ".."), encoding: "utf8" },
  );
  expect(shouty).toBe("");
});

it("words the Rankings data chip", () => {
  expect(dataChipText(null, 0)).toBe("FY26 data · Updated Nov 24, 2026");
  expect(
    dataChipText({ kind: "restored", at: "2026-11-30T15:00:00Z" }, 0),
  ).toMatch(/^Restored · Nov 30, 2026$/);
  expect(
    dataChipText({ kind: "updated", at: "2026-11-30T15:00:00Z" }, 1),
  ).toMatch(/^Updated · Nov 30, 2026$/);
});
