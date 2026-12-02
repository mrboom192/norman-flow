// Desktop zoom never rubber-bands, and the map opens at its final view.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { glideProgress } from "../src/components/mapGlide";

const src = readFileSync(join(__dirname, "../src/components/RoadMap.tsx"), "utf8");

it("never moves a glide backwards, even when a frame's time is before its start", () => {
  // A frame timestamp earlier than the start used to give negative progress:
  // the first step went the wrong way (the bounce).
  expect(glideProgress(100, 120)).toBe(0);
  expect(glideProgress(120, 120)).toBe(0);
  expect(glideProgress(230, 120)).toBe(0.5);
  expect(glideProgress(9999, 120)).toBe(1);
  expect(src).toMatch(/start \?\?= now;/);
  expect(src).not.toMatch(/\(now - start\) \/ 220/);
});

it("keeps the gesture's zoom in sync right after each commit, not after paint", () => {
  // A passive effect ran after newer wheel events and put an older zoom back.
  expect(src).toMatch(
    /useIsoLayoutEffect\(\(\) => \{\s*live\.current = \{ zoom: shownZoom, center, onZoomTo \};/,
  );
  expect(src).not.toMatch(
    /useEffect\(\(\) => \{\s*live\.current = \{ zoom: shownZoom/,
  );
});

it("starts a glide from what's showing, so +/- never jump in and back", () => {
  expect(src).toMatch(/setLiveZoom\(from\);\s*setGlide\(\{/);
  // The user's wheel, pinch or drag stops a glide from code.
  expect(src.match(/stopGlide\(\);/g)?.length).toBeGreaterThanOrEqual(3);
});

it("opens at its final view: worked out before paint, applied without a glide, faded in", () => {
  expect(src).toMatch(/setFocus\(\{ \.\.\.view, key: Date\.now\(\), instant: true \}\)/);
  expect(src).toMatch(/if \(instant \|\| reducedMotion\(\)\)/);
  expect(src).toContain('data-testid="map-fade"');
  expect(src).toMatch(/opacity: visible \? 1 : 0/);
  // Over the map, wheel and pinch never scroll or zoom the page.
  expect(src).toMatch(/touchAction: preview \? "auto" : "none"/);
  expect(src).toMatch(/overscrollBehavior: "none"/);
  expect(src).toMatch(/addEventListener\("wheel", onWheel, \{ passive: false \}\)/);
});
