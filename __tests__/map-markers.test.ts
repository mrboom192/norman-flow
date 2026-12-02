// Numbered map markers (crash hotspot top 10, ward top-5 badges) keep their
// own colors: a dark fill with a white number and a white ring, in every app
// color, light and dark, normal and colorblind. Before, ward badges were
// filled with the text color, which turns white in dark mode: white on white.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildTheme } from "../src/theme";
import { contrast } from "../src/theme/families";
import { appColors } from "../src/theme/palette";

it("reads in every app color, light and dark", () => {
  for (const [name, hex] of appColors)
    for (const dark of [false, true])
      for (const colorblind of [false, true]) {
        const c = buildTheme(hex, colorblind, dark);
        const where = `${name} ${dark ? "dark" : "light"}${colorblind ? " colorblind" : ""}`;
        for (const fill of [c.crashMarker, c.markerWard]) {
          // Never the same color for the fill and the number.
          expect(`${where} ${fill}`).not.toBe(`${where} ${c.markerText}`);
          expect([where, contrast(fill, c.markerText) >= 4.5]).toEqual([where, true]);
          // The marker stands out from the map: its fill or its ring.
          const edge = Math.max(
            contrast(fill, c.mapBackground),
            contrast(c.markerRing, c.mapBackground),
          );
          expect([where, edge >= 3]).toEqual([where, true]);
        }
      }
});

it("draws markers with the marker colors, not the text or app color", () => {
  for (const file of ["src/components/RoadMap.tsx", "src/components/RoadMap.native.tsx"]) {
    const s = readFileSync(join(__dirname, "..", file), "utf8");
    expect(s).toContain("fill: c.markerWard");
    expect(s).not.toMatch(/badges\.map\([\s\S]{0,120}fill: c\.ink/);
    expect(s).toContain("c.markerText");
    expect(s).toContain("c.markerRing");
  }
});
