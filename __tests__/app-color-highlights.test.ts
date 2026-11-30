// Every highlight follows the app color and stays readable, in light and dark
// mode: the selected-tab pill, header text, selected chips and buttons,
// switches, selected rows and outlines.
import { expect, it } from "@jest/globals";
import { buildTheme } from "../src/theme";
import { lightHeaderInk } from "../src/theme/families";
import { appColors, luminance, toggleThumb } from "../src/theme/palette";

const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it.each(appColors.map(([name, color]) => [name, color]))(
  "%s: the tab pill and every highlight are visible and readable",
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
      check("pill text", ratio(t.onTabPill, t.tabPill), 4.5);
      // Visible by its fill, or (White) by its outline.
      check(
        "pill on header",
        Math.max(
          ratio(t.tabPill, t.header),
          t.tabPillBorder === "transparent"
            ? 0
            : ratio(t.tabPillBorder, t.header),
        ),
        3,
      );
      check("no-count pill", ratio(t.onPillNone, t.pillNone), 4.5);
      check("tab labels", ratio(t.onHeaderMuted, t.header), 4.5);
      check("header text", ratio(t.onHeader, t.header), 4.5);
      check("selected chip text", ratio(t.onPrimary, t.primary), 4.5);
      check("switch knob", ratio(toggleThumb(t.primary), t.primary), 1.5);
      check("selected row text", ratio(t.ink, t.primaryTint), 4.5);
      check("outline", ratio(t.primaryOutline, t.surface), 3);
    }
  },
);

it("uses dark header text on light app colors, chosen by contrast", () => {
  for (const [name, color] of appColors) {
    const t = buildTheme(color, false, false);
    // Whichever of white or the dark ink reads better wins, and passes.
    const darkWins = ratio(lightHeaderInk, color) > ratio("#FFFFFF", color);
    expect([name, t.onHeader]).toEqual([
      name,
      darkWins ? lightHeaderInk : "#FFFFFF",
    ]);
    expect([name, ratio(t.onHeader, t.header) >= 4.5]).toEqual([name, true]);
  }
  for (const name of ["White", "Yellow", "Orange", "Purple", "Pink"]) {
    const color = appColors.find(([n]) => n === name)![1];
    expect([name, buildTheme(color, false, false).onHeader]).toEqual([
      name,
      lightHeaderInk,
    ]);
  }
});

it("gives each app color its own tab pill", () => {
  const pills = appColors.map(([, c]) => buildTheme(c, false, false).tabPill);
  expect(new Set(pills).size).toBeGreaterThanOrEqual(appColors.length - 1);
});
