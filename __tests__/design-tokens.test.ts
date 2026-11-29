// LINGGO design update: header, surfaces, chips and accents keep 4.5:1 text.
import { expect, it } from "@jest/globals";
import { appColorSet, colorblindColors, colors } from "../src/theme";
import {
  appColors,
  defaultPrimary,
  linggo,
  luminance,
} from "../src/theme/palette";

const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** `color` at `alpha` over `base`, as a hex string. */
const over = (color: string, alpha: number, base: string) =>
  `#${[1, 3, 5]
    .map((i) => {
      const c = parseInt(color.slice(i, i + 2), 16),
        b = parseInt(base.slice(i, i + 2), 16);
      return Math.round(c * alpha + b * (1 - alpha))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;

it("makes LINGGO the default app color, listed with the other swatches", () => {
  expect(defaultPrimary).toBe(linggo.navy);
  expect(appColors.map(([name]) => name)).toContain("LINGGO");
  expect(appColorSet(linggo.navy)).toMatchObject({
    header: "#283371",
    headerStrip: "#8288CF",
    primaryTint: "#E3E5F6",
    accent: "#F0A040",
  });
});

it("keeps header text readable for every app color", () => {
  for (const [, color] of appColors) {
    const set = appColorSet(color);
    expect(ratio(set.onHeader, set.header)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(set.onHeaderMuted, set.header)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(set.onAccent, set.accent)).toBeGreaterThanOrEqual(4.5);
  }
});

it("keeps body text readable on the new page and list surfaces", () => {
  expect(colors.background).toBe("#F4F5FA");
  for (const surface of [
    colors.background,
    colors.dataSurface,
    colors.surface,
  ]) {
    expect(ratio(colors.ink, surface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colors.muted, surface)).toBeGreaterThanOrEqual(4.5);
  }
});

it("keeps V/C chip numbers readable in both palettes", () => {
  for (const chip of [
    colors.vcChipUnder,
    colors.vcChipOver,
    colorblindColors.vcChipUnder,
    colorblindColors.vcChipOver,
  ])
    for (const base of [colors.surface, colors.dataSurface])
      expect(ratio(colors.ink, over(chip, 0.14, base))).toBeGreaterThanOrEqual(
        4.5,
      );
  expect(colors.vcChipUnder).toBe("#118DFF");
  expect(colors.vcChipOver).toBe("#D64550");
});

it("keeps dark-mode accent fills and text readable", () => {
  // LINGGO accent fills turn lavender with dark text in dark mode.
  expect(ratio(colors.ink, linggo.lavender)).toBeGreaterThanOrEqual(4.5);
  // White and muted text on the navy dark surfaces.
  for (const surface of ["#121733", "#1B2148", "#222A55", "#20274F"]) {
    expect(ratio(colors.white, surface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colors.darkMuted, surface)).toBeGreaterThanOrEqual(4.5);
  }
});
