// Smooth map zoom (layers redrawn once, when the zoom settles), the full-
// screen map owning touch gestures, full-width phone lists and the Menu's
// white group header rows.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const map = read("src/components/RoadMap.tsx");

it("zooms by scaling the viewBox and commits the zoom once it settles", () => {
  // Mid-zoom only the viewBox follows the live zoom.
  expect(map).toMatch(/const k = shownZoom \/ zoom;/);
  // Wheel and trackpad steps settle after 180 ms; a pinch commits on release.
  expect(map).toMatch(/commitTimer\.current = setTimeout\(commit, 180\)/);
  expect(map).toMatch(
    /if \(pinch\.current && commitTimer\.current\) commit\(\);/,
  );
  // Double-tap glides; the + / − buttons and zoom-to-fit animate too.
  expect(map).toMatch(
    /glideTo\(live\.current\.zoom \* 2, e\.clientX, e\.clientY\)/,
  );
  expect(map).toMatch(/setAnimateFrom\(lastZoom\)/);
  // The Google camera follows the live zoom (its own smooth zoom).
  expect(map).toMatch(/projection\.scale \* shownZoom \* pixelsPerUnit/);
});

it("gives the full-screen map every touch gesture", () => {
  expect(map).toMatch(
    /addEventListener\("touchmove", onTouchMove, \{ passive: false \}\)/,
  );
  expect(map).toMatch(/touchAction: preview \? "auto" : "none"/);
});

it("draws phone lists full width and the Menu as white header rows", () => {
  const menu = read("src/app/(tabs)/menu.tsx");
  expect(menu).toMatch(
    /marginHorizontal: -16,\s*backgroundColor: c\.surface,\s*borderTopWidth: 1,\s*borderBottomWidth: 1/,
  );
  expect(menu).toMatch(/style=\{\{ minHeight: 54, paddingHorizontal: 16 \}\}/);
  // Row dividers line up with the text.
  expect(menu).toMatch(/left: 36,\s*right: 0,\s*height: 1/);
  const layers = read("src/components/DataLayers.tsx");
  expect(layers).toMatch(
    /desktop\s*\?\s*\{ gap: 10 \}\s*:\s*\{\s*marginHorizontal: -16/,
  );
});
