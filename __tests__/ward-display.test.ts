// Ward names and Ward colors on the map: zoom-aware labels, account sync of
// the two switches, and the FAQ, glossary and tour wording.
import { expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { wardLabelScale } from "../src/analysis/mapLayers";
import { glossary } from "../src/config/glossary";
import { tourSteps, stepText } from "../src/config/tours";
import { readAccountPrefs } from "../src/services/cloud/prefs";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const root = join(__dirname, "..");

it("hides ward names zoomed far out and shrinks them at the normal view", () => {
  expect(wardLabelScale(0.5)).toBe(0);
  expect(wardLabelScale(0.79)).toBe(0);
  expect(wardLabelScale(1)).toBe(0.85);
  expect(wardLabelScale(2)).toBe(1);
  expect(wardLabelScale(Number.NaN)).toBe(0);
});

it("reads the account's ward switches and ignores anything else", () => {
  expect(
    readAccountPrefs({ prefs: { mapWardNames: false, mapWardFills: true } }),
  ).toEqual({ mapWardNames: false, mapWardFills: true });
  expect(readAccountPrefs({ prefs: { mapWardNames: "no", other: 1 } })).toEqual(
    {},
  );
  expect(readAccountPrefs(undefined)).toEqual({});
});

it("puts both switches on the Ward boundaries card, always visible", () => {
  const layers = readFileSync(
    join(root, "src/components/DataLayers.tsx"),
    "utf8",
  );
  expect(layers).toMatch(/layer === "wards" && <WardDisplay \/>/);
  expect(layers).toMatch(/"Ward names"/);
  expect(layers).toMatch(/"Ward colors"/);
  for (const map of ["RoadMap.tsx", "RoadMap.native.tsx"]) {
    const src = readFileSync(join(root, "src/components", map), "utf8");
    expect([map, /mapWardFills/.test(src)]).toEqual([map, true]);
    expect([map, /wardLabelZoom/.test(src)]).toEqual([map, true]);
  }
  // The segment card still names the ward with the labels off.
  expect(
    readFileSync(join(root, "src/components/SegmentCard.tsx"), "utf8"),
  ).toMatch(/s\.wards\.join/);
});

it("explains the switches in the chatbot, glossary and detailed tour", () => {
  expect(answerQuestion("how do I hide the ward names?", null).text).toMatch(
    /Ward names turns the “Ward 1” to “Ward 8” labels on or off, and Ward colors/,
  );
  expect(glossary.find((g) => g.term === "Data layers")?.definition).toMatch(
    /Ward names .* Ward colors/,
  );
  const step = tourSteps.detailed.find(
    (s) => s.title === "Ward names, colors and focus",
  )!;
  expect(stepText(step.body, {} as never)).toMatch(/Ward boundaries.*names and colors/);
});

it("shows no layer count on Data layers", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const src = readFileSync(
    require.resolve("../src/components/DataLayers.tsx"),
    "utf8",
  );
  expect(src).not.toMatch(/layers shown|one ranking layer at a time/);
});
