// LINGGO design update: header, surfaces, chips and accents keep 4.5:1 text.
import { lightHeaderInk } from "../src/theme/families";
import { expect, it } from "@jest/globals";
import {
  appColorSet,
  buildTheme,
  colorblindColors,
  colors,
} from "../src/theme";
import {
  appColors,
  defaultPrimary,
  linggo,
  luminance,
  themeColors,
  toggleThumb,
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
  expect(appColors[0]).toEqual(["Navy", linggo.navy]);
  // Navy header and tab bar, lavender tint, gold as the one accent.
  expect(appColorSet(linggo.navy)).toMatchObject({
    header: "#263577",
    primaryTint: "#DDE0F5",
    primary: "#B9C2F2",
    accent: "#B9C2F2",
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
  expect(colors.background).toBe("#EEF0FB");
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

it("offers the brief's app colors and keeps the earlier ones", () => {
  expect(appColors.map(([name]) => name)).toEqual([
    "Navy",
    "Red",
    "Orange",
    "Yellow",
    "Green",
    "Blue",
    "Purple",
    "Pink",
    "White",
    "Brown",
    "Black",
  ]);
});

it("passes WCAG AA for header, buttons, chips and tabs in every color, light and dark", () => {
  for (const [name, color] of appColors)
    for (const dark of [false, true]) {
      const t = buildTheme(color, false, dark);
      const where = `${name} ${dark ? "dark" : "light"}`;
      const check = (a: string, b: string, what: string) =>
        expect([where, what, ratio(a, b) >= 4.5]).toEqual([where, what, true]);
      check(t.onHeader, t.header, "header text");
      check(t.onHeaderMuted, t.header, "header secondary text");
      check(t.onPrimary, t.primary, "button / selected chip text");
      check(t.onAccent, t.accent, "accent tag text");
      check(t.primaryText, t.surface, "accent text on cards");
      check(t.primaryText, t.primaryTint, "selected tab label");
      // The switch knob shows on its "on" track.
      expect([where, ratio(toggleThumb(t.primary), t.primary) >= 1.5]).toEqual([
        where,
        true,
      ]);
    }
});

it("uses dark text on the light headers and white text on the deep colors", () => {
  // Decided by contrast: Yellow, Orange, Purple, Pink and White are light.
  for (const name of ["Yellow", "Orange", "Purple", "Pink", "White"]) {
    const c = appColors.find(([n]) => n === name)![1];
    expect([name, appColorSet(c).onHeader]).toEqual([name, lightHeaderInk]);
    // Light headers keep the chosen shade itself (never darkened).
    expect(appColorSet(c).header.toLowerCase()).toBe(c.toLowerCase());
  }
  for (const c of [
    linggo.navy,
    themeColors.red,
    themeColors.brown,
    themeColors.black,
    "#0d7719",
    "#1056c7",
  ])
    expect(appColorSet(c).onHeader).toBe(colors.white);
  // White: white header with a thin border so it doesn't blend into the page.
  expect(appColorSet(themeColors.white)).toMatchObject({
    header: "#FFFFFF",
    headerStripWidth: 1,
  });
  expect(
    ratio(appColorSet(themeColors.white).headerStrip, colors.white),
  ).toBeGreaterThan(1.3);
});

it("never changes data colors when the app color changes", () => {
  const navy = buildTheme(linggo.navy, false, false);
  for (const [, color] of appColors)
    for (const colorblind of [false, true]) {
      const t = buildTheme(color, colorblind, false);
      const base = buildTheme(linggo.navy, colorblind, false);
      for (const key of [
        "vcScale",
        "vcChipOver",
        "vcChipUnder",
        "collisionScale",
        "combinedTiers",
        "wardColors",
        "crashHeat",
        "medals",
        "medalBorders",
        "wardFills",
        "wardStrokes",
        "segmentShort",
        "segmentOneMile",
        "segmentLong",
        "pillOver",
        "onPillOver",
        "pillWatch",
        "onPillWatch",
        "pillRoom",
        "onPillRoom",
        "danger",
        "dangerText",
      ] as const)
        if (key in navy)
          expect([color, key, t[key as keyof typeof t]]).toEqual([
            color,
            key,
            base[key as keyof typeof base],
          ]);
    }
});

it("keeps the reset/warning red readable in every app color, light and dark", () => {
  for (const [name, color] of appColors)
    for (const dark of [false, true]) {
      const t = buildTheme(color, false, dark);
      for (const bg of [t.surface, t.dataSurface, t.background, t.controlsCard])
        expect([name, dark, ratio(t.dangerText, bg) >= 4.5]).toEqual([
          name,
          dark,
          true,
        ]);
      // The red Restore button in the confirm dialog: white on red.
      expect(ratio(t.onDanger, t.danger)).toBeGreaterThanOrEqual(4.5);
      // The app's error red, never the over-capacity color.
      expect(t.dangerText).not.toBe(t.vcChipOver);
    }
});

it("draws Menu section dividers stronger than the item dividers", () => {
  for (const [name, color] of appColors)
    for (const dark of [false, true]) {
      const t = buildTheme(color, false, dark);
      const section = ratio(t.sectionDivider, t.background);
      const item = ratio(t.divider, t.surface);
      expect([name, dark, section > item, section >= 1.4]).toEqual([
        name,
        dark,
        true,
        true,
      ]);
    }
});
