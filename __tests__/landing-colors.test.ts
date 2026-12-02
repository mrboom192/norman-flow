// /landing's own look: a light page with dark navy buttons, readable in light
// and dark, without changing the app's colors.
import { readFileSync } from "fs";
import { describe, expect, it } from "@jest/globals";
import { buildTheme } from "../src/theme";
import { landingColors, landingTheme } from "../src/theme/landing";
import { linggo, luminance } from "../src/theme/palette";

const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const themeFor = (dark: boolean) => landingTheme(buildTheme(linggo.navy, false, dark), dark);

describe.each([false, true])("landing colors (dark %s)", (dark) => {
  const c = themeFor(dark);
  const backs = [c.background, c.surface, c.header];
  it("text reads at 4.5:1 on the page, cards and header", () => {
    for (const bg of [c.background, c.surface]) {
      expect(ratio(c.ink, bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.muted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.primaryText, bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.dangerText, bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.successText, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(c.onHeader, c.header)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.onHeaderMuted, c.header)).toBeGreaterThanOrEqual(4.5);
  });
  it("main buttons are navy with white text, pressed is darker", () => {
    expect(c.onPrimary).toBe("#FFFFFF");
    expect(ratio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.onPrimary, c.primaryPressed!)).toBeGreaterThanOrEqual(4.5);
    expect(luminance(c.primaryPressed!)).toBeLessThan(luminance(c.primary));
    // The button (or its edge) stands out from everything it sits on.
    for (const bg of backs)
      expect(
        Math.max(ratio(c.primary, bg), ratio(c.primaryOutline, bg)),
      ).toBeGreaterThanOrEqual(3);
  });
  it("unselected buttons have a navy edge and navy text", () => {
    for (const bg of [c.background, c.surface]) {
      expect(ratio(c.outlineBorder!, bg)).toBeGreaterThanOrEqual(3);
      expect(ratio(c.outlineText!, c.outlineFill!)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(c.primaryText, c.primaryTint)).toBeGreaterThanOrEqual(4.5);
  });
  it("status pills stay readable", () => {
    for (const [fill, text] of [
      [c.pillOver, c.onPillOver],
      [c.pillWatch, c.onPillWatch],
      [c.pillRoom, c.onPillRoom],
      [c.pillNone, c.onPillNone],
    ])
      expect(ratio(text, fill)).toBeGreaterThanOrEqual(4.5);
    // Changed cells use the watch text on cards.
    expect(ratio(c.onPillWatch, c.surface)).toBeGreaterThanOrEqual(4.5);
  });
});

it("light /landing is a light page with a white header and navy buttons", () => {
  const c = themeFor(false);
  expect(c.background).toBe(landingColors.light.page);
  expect(c.surface).toBe("#FFFFFF");
  expect(c.cardBorder).toBe("#E3E6EF");
  expect(c.header).toBe("#FFFFFF");
  expect(c.onHeader).toBe(linggo.header);
  expect(c.primary).toBe(linggo.header);
});

it("the app's own Navy theme is unchanged", () => {
  for (const dark of [false, true]) {
    const app = buildTheme(linggo.navy, false, dark);
    expect(app.primary).not.toBe(landingColors.light.navy);
    expect(app.primaryPressed).toBeUndefined();
    expect(app.outlineBorder).toBeUndefined();
    expect(app.cardBorder).toBeUndefined();
  }
  const src = readFileSync("src/app/landing.tsx", "utf8");
  expect(src).toMatch(/landing: true/);
  // Only /landing turns it on.
  for (const f of ["src/app/qr.tsx", "src/app/_layout.tsx"])
    expect(readFileSync(f, "utf8")).not.toMatch(/landing: true/);
});
