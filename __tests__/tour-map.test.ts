// Presentation tour, "The full map": the map is built a step early (the Home
// map card), shows all of Norman (no ward focus) with every segment and the
// ward colors, stays mounted through Tap a segment and Search, and sits under
// a light dim so the audience can see it.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { TourContext } from "../src/analysis/tourContext";
import { tourSteps } from "../src/config/tours";
import { preloadBasemap } from "../src/components/GoogleBasemap";

const src = (file: string) =>
  readFileSync(join(__dirname, "../src", file), "utf8");
const steps = tourSteps.presentation;
const step = (title: string) => steps.find((s) => s.title === title)!;
const ctx = { storyRoadId: "LINDSEY ST | 03" } as TourContext;

describe("the presentation tour's map steps", () => {
  it("sets up all of Norman on the step before the map", () => {
    const home = step("Every segment, by ward");
    expect(home.route).toBe("/");
    expect(steps[steps.indexOf(home) + 1].route).toBe("/search");
    const setup = home.setup!(ctx);
    expect(setup).toEqual({
      selected: null,
      mapScopeWard: undefined,
      mapCrashYear: undefined,
    });
    expect("mapScopeWard" in setup).toBe(true);
  });

  it("opens the full map on the whole city, with segments and wards", () => {
    const full = step("The full map");
    const setup = full.setup!(ctx);
    expect("mapScopeWard" in setup && setup.mapScopeWard).toBeUndefined();
    expect(setup.mapReset).toBeGreaterThan(0);
    expect(full.mapView?.layers).toEqual({ segments: true, wards: true });
    // On phones the city sits below the card.
    expect(full.mapView?.lowerCity).toBeGreaterThan(0);
    expect(full.mapView?.lowerCity).toBeLessThan(0.3);
  });

  it("keeps the same layers on Tap a segment and Search (no redraw)", () => {
    const [full, tap, search] = ["The full map", "Tap a segment", "Search"].map(step);
    expect(steps.indexOf(tap)).toBe(steps.indexOf(full) + 1);
    expect(steps.indexOf(search)).toBe(steps.indexOf(tap) + 1);
    expect(tap.mapView?.layers).toBe(full.mapView?.layers);
    expect(search.mapView?.layers).toBe(full.mapView?.layers);
    // Only the whole-city step is lowered; a selected road isn't.
    expect(tap.mapView?.lowerCity).toBeUndefined();
  });
});

describe("the tour runner and the map", () => {
  it("builds the map screen and loads the map script a step ahead", () => {
    const tour = src("components/CoachTour.tsx");
    expect(tour).toMatch(/next\?\.route === "\/search"/);
    expect(tour).toMatch(/router\.prefetch\?\.\("\/search"\)/);
    expect(tour).toMatch(/preloadBasemap\(\)/);
  });

  it("dims the map lightly, and other pages as before", () => {
    const mapShade = src("components/CoachTour.tsx").match(/mapShade = "([^"]+)"/)![1];
    const alpha = Number(mapShade.match(/,\s*([\d.]+)\)$/)![1]);
    expect(alpha).toBeGreaterThan(0.15);
    expect(alpha).toBeLessThanOrEqual(0.3);
    expect(src("components/CoachTour.tsx")).toMatch(
      /current\.route === "\/search" \? mapShade : "rgba\(24,12,20,0\.68\)"/,
    );
  });

  it("shows the roads and wards right away during a tour, never a blank map", () => {
    const map = src("components/RoadMap.tsx");
    // No waiting for street tiles, and no load-error message over the map.
    expect(map).toMatch(/\(touring \|\| !hasBasemap/);
    expect(map).toMatch(/!touringMap && \(\s*<MapLoadError/);
    // A map built while hidden keeps measuring until it has a size.
    expect(map).toMatch(/if \(measured\) return;\s*const timer = setInterval/);
  });

  it("reruns a step's setup when a tour starts again", () => {
    expect(src("components/CoachTour.tsx")).toMatch(
      /if \(!stepKey\) setupFor\.current = null;/,
    );
  });

  it("preloads nothing without a map key", () => {
    expect(() => preloadBasemap()).not.toThrow();
  });
});
