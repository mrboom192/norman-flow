// Everything stays readable in every theme: every app color, light and dark,
// normal and colorblind. Text on any fill needs 4.5:1; shapes that carry
// meaning on their own (markers, chart bars and lines, outlines, swatch
// edges) need 3:1. Data colors (status, heat, segment length, wards) are
// fixed and never come from the app color. Font choice (Easy-read) and Bold
// text don't change any color, so one pass covers them.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildTheme } from "../src/theme";
import { contrast } from "../src/theme/families";
import { appColors } from "../src/theme/palette";

type Theme = ReturnType<typeof buildTheme>;
type Pair = [what: string, fg: string, bg: string, min: number];

const TEXT = 4.5;
const SHAPE = 3;

/** Every color pair the app draws, for one theme. */
function pairs(c: Theme): Pair[] {
  const surfaces: [string, string][] = [
    ["page", c.background],
    ["card", c.surface],
    ["grouped list", c.dataSurface],
    ["controls", c.controlsCard],
  ];
  const list: Pair[] = [];
  for (const [name, bg] of surfaces) {
    list.push([`body text on ${name}`, c.ink, bg, TEXT]);
    list.push([`muted text on ${name}`, c.muted, bg, TEXT]);
    list.push([`links and tappable numbers on ${name}`, c.primaryText, bg, TEXT]);
    list.push([`delete red on ${name}`, c.dangerText, bg, TEXT]);
    list.push([`success text on ${name}`, c.successText, bg, TEXT]);
    // Focus and selected outlines, switch edges.
    list.push([`selected outline on ${name}`, c.primaryOutline, bg, SHAPE]);
  }
  list.push(
    // Header and tab bar.
    ["header title", c.onHeader, c.header, TEXT],
    ["header secondary text", c.onHeaderMuted, c.header, TEXT],
    ["selected tab icon and label", c.onTabPill, c.tabPill, TEXT],
    // Buttons, chips, switches, badges (Inbox unread count).
    ["main button / selected chip / badge", c.onPrimary, c.primary, TEXT],
    ["accent button", c.onAccent, c.accent, TEXT],
    ["selected row text", c.ink, c.primaryTint, TEXT],
    ["tinted tile text", c.onTileTint, c.tileTint, TEXT],
    ["red button", c.onDanger, c.danger, TEXT],
    ["notice banner", c.onNotice, c.noticeFill, TEXT],
    // Status pills.
    ["Over capacity pill", c.onPillOver, c.pillOver, TEXT],
    ["Watch list pill", c.onPillWatch, c.pillWatch, TEXT],
    ["Room to spare pill", c.onPillRoom, c.pillRoom, TEXT],
    ["No count pill", c.onPillNone, c.pillNone, TEXT],
    // Chat bubbles.
    ["chat: your message", c.onPrimary, c.primary, TEXT],
    ["chat: answer", c.ink, c.surface, TEXT],
    // Rank shields: medals use dark ink, the rest the card colors.
    ...c.medals.map(
      (m, i): Pair => [`rank shield ${i + 1}`, "#171717", m, TEXT],
    ),
    ["rank shield 4+", c.ink, c.surface, TEXT],
    // V/C chips (tinted border, dark number on the card).
    ["V/C chip under 1.0 edge", c.vcChipUnder, c.surface, SHAPE],
    ["V/C chip over 1.0 edge", c.vcChipOver, c.surface, SHAPE],
    // Split bar text.
    ...c.splitColors.map(
      (s, i): Pair => [`split bar ${i + 1}`, c.onSplitColors[i], s, TEXT],
    ),
    // Charts on cards.
    ["bar chart bars", c.barFull, c.surface, SHAPE],
    ["donut: counted", c.donutCounted, c.surface, SHAPE],
    ["chart lines and the dashed watch line", c.ink, c.surface, SHAPE],
    ["trend line", c.primaryText, c.surface, SHAPE],
    // Legend swatch edges (light data colors need an edge to show).
    ["legend swatch edge", c.swatchEdge, c.surface, SHAPE],
    // Map: numbered markers, their halos, tags and labels.
    ["hotspot number", c.markerText, c.crashMarker, TEXT],
    ["ward badge number", c.markerText, c.markerWard, TEXT],
    ["Over capacity map tag", c.surface, c.ink, TEXT],
    ["ward label on its halo", c.ink, c.surface, TEXT],
    ["map popup text", c.ink, c.surface, TEXT],
  );
  return list;
}

/** Map shapes: the fill or the outline has to stand out from the map. */
function mapShapes(c: Theme): [string, string, string][] {
  return [
    ["hotspot marker", c.crashMarker, c.markerRing],
    ["ward badge", c.markerWard, c.markerRing],
    ["Over capacity tag", c.ink, c.surface],
    ["selected road", c.ink, c.surface],
  ];
}

// Light, dark and satellite (dark imagery) behind the map.
const satellite = "#3A4A3A";

const themes = appColors.flatMap(([name, hex]) =>
  [false, true].flatMap((dark) =>
    [false, true].map((colorblind) => ({
      label: `${name} ${dark ? "dark" : "light"}${colorblind ? " colorblind" : ""}`,
      c: buildTheme(hex, colorblind, dark),
    })),
  ),
);

it("covers every app color in light and dark", () => {
  expect(appColors.map(([n]) => n)).toEqual([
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
  expect(themes).toHaveLength(44);
});

it("has enough contrast for every text and shape pair, in every theme", () => {
  const failures: string[] = [];
  for (const { label, c } of themes)
    for (const [what, fg, bg, min] of pairs(c)) {
      const ratio = contrast(fg, bg);
      if (ratio < min)
        failures.push(`${label}: ${what} ${fg} on ${bg} = ${ratio.toFixed(2)} (needs ${min})`);
    }
  expect(failures).toEqual([]);
});

it("keeps every map marker visible on light, dark and satellite maps", () => {
  const failures: string[] = [];
  for (const { label, c } of themes)
    for (const background of [c.mapBackground, "#F5F5F5", "#1F1F1F", satellite])
      for (const [what, fill, edge] of mapShapes(c)) {
        const best = Math.max(contrast(fill, background), contrast(edge, background));
        // The outline also has to show against the fill it surrounds.
        if (best < SHAPE || contrast(fill, edge) < SHAPE)
          failures.push(`${label}: ${what} on ${background}`);
      }
  expect(failures).toEqual([]);
});

it("never takes data colors from the app color", () => {
  const data = (c: Theme) =>
    JSON.stringify([
      c.pillOver, c.pillWatch, c.pillRoom, c.onPillOver, c.onPillWatch, c.onPillRoom,
      c.crashHeatColors, c.crashMarker, c.markerWard, c.markerText, c.markerRing,
      c.vcScale, c.collisionScale, c.combinedTiers, c.wardFills, c.wardStrokes,
      c.segmentShort, c.segmentLong, c.segmentOneMile, c.medals, c.vcChipUnder, c.vcChipOver,
    ]);
  for (const dark of [false, true])
    for (const colorblind of [false, true]) {
      const looks = new Set(
        appColors.map(([, hex]) => data(buildTheme(hex, colorblind, dark))),
      );
      expect([dark, colorblind, looks.size]).toEqual([dark, colorblind, 1]);
    }
});

it("never draws a marker's number in the same color as its fill", () => {
  for (const file of [
    "src/components/RoadMap.tsx",
    "src/components/RoadMap.native.tsx",
    "src/components/CrashPointDots.tsx",
  ]) {
    const s = readFileSync(join(__dirname, "..", file), "utf8");
    // Marker numbers and rings use the marker tokens, not white or ink.
    expect([file, /fill=\{c\.white\}|color: c\.white/.test(s)]).toEqual([file, false]);
  }
});

it("gives legend swatches an edge", () => {
  const legend = readFileSync(
    join(__dirname, "../src/components/MapLegend.tsx"),
    "utf8",
  );
  expect(legend.match(/borderColor: c\.swatchEdge/g)?.length).toBeGreaterThanOrEqual(2);
});
