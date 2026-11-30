// Ward opacity and border thickness: all wards at once, or one ward that
// overrides the all-wards setting; saved and synced like the other map prefs.
import { expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  defaultLayerStyle,
  hasWardOverride,
  normalizeLayerStyles,
  normalizeWardOverrides,
  wardStyle,
} from "../src/analysis/mapLayers";
import { readAccountPrefs } from "../src/services/cloud/prefs";

jest.mock("../src/services/cloud/client", () => ({ getSupabase: () => null }));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("uses the all-wards setting unless a ward has its own", () => {
  const all = { opacity: 0.6, width: 2 };
  const overrides = { 3: { opacity: 0 }, 6: { width: 1.5 } };
  expect(wardStyle(all, overrides, 1)).toEqual({ opacity: 0.6, width: 2 });
  // Ward 3: color off (0%), border from All wards.
  expect(wardStyle(all, overrides, 3)).toEqual({ opacity: 0, width: 2 });
  expect(wardStyle(all, overrides, 6)).toEqual({ opacity: 0.6, width: 1.5 });
  expect([1, 3, 6].map((w) => hasWardOverride(overrides, w))).toEqual([
    false,
    true,
    true,
  ]);
});

it("cleans saved ward settings", () => {
  expect(
    normalizeWardOverrides({
      2: { opacity: 1.7, width: 9 },
      9: { opacity: 0.5 },
      4: { opacity: "x" },
      5: { opacity: 0 },
    }),
  ).toEqual({ 2: { opacity: 1, width: 3 }, 5: { opacity: 0 } });
  // All wards can go to 0% (every color off, boundaries stay).
  expect(normalizeLayerStyles({ wards: { opacity: 0 } }).wards.opacity).toBe(0);
  expect(normalizeLayerStyles(undefined).wards).toEqual(defaultLayerStyle);
});

it("syncs ward settings with the account", () => {
  const prefs = readAccountPrefs({
    prefs: {
      wardAll: { opacity: 0.4, width: 2 },
      wardOverrides: { 7: { opacity: 0 } },
    },
  });
  expect(prefs.wardAll).toEqual({ opacity: 0.4, width: 2 });
  expect(prefs.wardOverrides).toEqual({ 7: { opacity: 0 } });
});

it("draws sliders with an accent fill, a light gray track and a 24px knob", () => {
  const slider = read("src/components/RangeSlider.tsx");
  expect(slider).toMatch(/const KNOB = 24;/);
  expect(slider).toMatch(/backgroundColor: c\.primary/);
  expect(slider).toMatch(/backgroundColor: c\.sliderTrack/);
  expect(slider).toMatch(/borderWidth: 2,\s*borderColor: c\.primaryOutline/);
  const layers = read("src/components/DataLayers.tsx");
  expect(layers).not.toMatch(/@expo\/ui/);
  // Pills wrap instead of scrolling sideways.
  const pills = layers.slice(layers.indexOf("export function Pills"));
  expect(pills).toMatch(/flexWrap: "wrap"/);
  expect(pills).not.toMatch(/horizontal/);
});
