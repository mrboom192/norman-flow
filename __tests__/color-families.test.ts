// Every app color has its own full set (page, tints, accent, text), built
// from its own hue, and everything stays readable in light and dark mode.
// Status pills, rank badges, map colors and the delete red never change.
import { expect, it } from "@jest/globals";
import { buildTheme } from "../src/theme";
import {
  colorFamily,
  contrast as ratio,
  lightHeaderInk,
} from "../src/theme/families";
import { appColors, linggo, savedAppColor } from "../src/theme/palette";

// Navy's lavender set: no other app color may use any of it.
const lavender = [
  linggo.page,
  linggo.tint,
  linggo.periwinkle,
  linggo.lavender,
  linggo.lightLavender,
  "#C9CDE8",
  "#B4B9DE",
  "#6E75C7",
  "#BFC3EC",
  "#121733",
  "#1B2148",
  "#222A55",
  "#2A3263",
  "#39427A",
  "#20274F",
].map((c) => c.toLowerCase());

it.each(appColors.map(([name, color]) => [name, color]))(
  "%s: a full set, readable in light and dark mode",
  (name, color) => {
    for (const dark of [false, true]) {
      const t = buildTheme(color, false, dark);
      const check = (what: string, value: number, min: number) =>
        expect([name, dark, what, value >= min]).toEqual([
          name,
          dark,
          what,
          true,
        ]);
      // Bars and selected items.
      check("header text", ratio(t.onHeader, t.header), 4.5);
      check("header secondary text", ratio(t.onHeaderMuted, t.header), 4.5);
      check("selected tab", ratio(t.onTabPill, t.tabPill), 4.5);
      check("buttons and chips", ratio(t.onPrimary, t.primary), 4.5);
      check("accent text", ratio(t.onAccent, t.accent), 4.5);
      // Text on the page, cards, tints and controls.
      for (const [where, bg] of [
        ["page", t.background],
        ["card", t.surface],
        ["grouped list", t.dataSurface],
        ["controls", t.controlsCard],
        ["selected row", t.primaryTint],
      ] as const) {
        check(`text on ${where}`, ratio(t.ink, bg), 4.5);
        check(`muted text on ${where}`, ratio(t.muted, bg), 4.5);
      }
      check("link text on page", ratio(t.primaryText, t.background), 4.5);
      check("link text on cards", ratio(t.primaryText, t.surface), 4.5);
      check("icon tiles", ratio(t.onTileTint, t.tileTint), 4.5);
      // Status pills keep their colors and read on every background.
      check("over capacity pill", ratio(t.onPillOver, t.pillOver), 4.5);
      check("watch list pill", ratio(t.onPillWatch, t.pillWatch), 4.5);
      check("room to spare pill", ratio(t.onPillRoom, t.pillRoom), 4.5);
      check("no count pill", ratio(t.onPillNone, t.pillNone), 4.5);
      for (const bg of [t.background, t.surface, t.dataSurface]) {
        check("over capacity edge", ratio(t.pillOverBorder, bg), 1.4);
        check("watch list edge", ratio(t.pillWatchBorder, bg), 1.4);
        check("room to spare edge", ratio(t.pillRoomBorder, bg), 1.5);
        check("delete red", ratio(t.dangerText, bg), 4.5);
        t.medalBorders.forEach((m, i) =>
          check(`#${i + 1} badge edge`, ratio(m, bg), 1.4),
        );
      }
      check("delete button", ratio(t.onDanger, t.danger), 4.5);
      // The page and cards stand apart, and the page is the color's own.
      if (!dark) check("page vs cards", ratio(t.surface, t.background), 1.04);
      if (name !== "Navy")
        for (const key of [
          "background",
          "dataSurface",
          "tileTint",
          "controlsCard",
          "primaryTint",
          "primary",
          "controlsBorder",
          "sectionDivider",
        ] as const)
          expect([
            name,
            dark,
            key,
            lavender.includes(t[key].toLowerCase()),
          ]).toEqual([name, dark, key, false]);
    }
  },
);

it("builds each set from the color's own hue, light to dark", () => {
  for (const [name, color] of appColors) {
    const f = colorFamily(color);
    // Page lightest, then tint, then accent.
    const lum = (c: string) => ratio(c, "#000000");
    expect([
      name,
      lum(f.page) > lum(f.tint),
      lum(f.tint) > lum(f.accent),
    ]).toEqual([name, true, true]);
    // The header is the chosen shade itself (Navy's bar is its header navy).
    expect([name, f.header.toLowerCase()]).toEqual([
      name,
      (name === "Navy" ? linggo.header : color).toLowerCase(),
    ]);
  }
  // White and Black use neutral grays.
  for (const name of ["White", "Black"]) {
    const f = colorFamily(appColors.find(([n]) => n === name)![1]);
    for (const c of [f.page, f.tint, f.accent]) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      expect([name, Math.max(r, g, b) - Math.min(r, g, b) <= 10]).toEqual([
        name,
        true,
      ]);
    }
  }
  // Light headers take the dark ink.
  for (const name of ["Orange", "Yellow", "Purple", "Pink", "White"])
    expect([
      name,
      colorFamily(appColors.find(([n]) => n === name)![1]).onHeader,
    ]).toEqual([name, lightHeaderInk]);
});

it("keeps the chosen color, moving older shades to today's", () => {
  expect(savedAppColor("#C2410C")).toBe("#fab176");
  expect(savedAppColor("#F4A261")).toBe("#fab176");
  expect(savedAppColor("#ef985e")).toBe("#fab176");
  expect(savedAppColor("#188523")).toBe("#0d7719");
  expect(savedAppColor("#1a8f26")).toBe("#0d7719");
  expect(savedAppColor("#C96FF2")).toBe("#de9bfd");
  expect(savedAppColor("#f6b0e8")).toBe("#fa8abb");
  expect(savedAppColor("#E9B824")).toBe("#f0ce5c");
  // Current shades stay; the very first default and junk go to Navy.
  for (const [, color] of appColors) expect(savedAppColor(color)).toBe(color);
  expect(savedAppColor("#c2255c")).toBe(linggo.navy);
  expect(savedAppColor(undefined)).toBe(linggo.navy);
  expect(savedAppColor("pink")).toBe(linggo.navy);
});
