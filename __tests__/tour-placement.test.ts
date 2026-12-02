// Tour highlights go in the free space between the status bar / notch and
// the tour card: centered when they fit, top 16px below the safe area when
// they're taller, with extra room at the bottom of the page when needed.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  cardSide,
  edgePad,
  freeSpace,
  scrollPlan,
  targetTop,
} from "../src/components/tourPlacement";

// An iPhone: 47px status bar, the card's top at 591px.
const space = freeSpace(47, 591);

it("keeps 16px from the safe area and from the card", () => {
  expect(edgePad).toBe(16);
  expect(space).toEqual({ top: 63, bottom: 575 });
});

it("centers an item that fits, and puts a tall one's top just below the safe area", () => {
  // Step 8's Segment card (about 380px tall): centered, title well below the notch.
  const top = targetTop(380, space);
  expect(top).toBe(63 + (512 - 380) / 2);
  expect(top + 380).toBeLessThanOrEqual(575);
  // Taller than the space: its top (and title) 16px below the safe area.
  expect(targetTop(900, space)).toBe(63);
});

it("scrolls by the difference, and asks for room when the page is too short", () => {
  // The item is at 20px (under the status bar) with the page scrolled 1000px.
  const plan = scrollPlan(20, 380, space, 1000, 5000);
  expect(plan.scrollTop).toBe(1000 + 20 - targetTop(380, space));
  expect(plan.extra).toBe(0);
  // Near the bottom of the page: it can only scroll 1050px, so 74px more room.
  const near = scrollPlan(700, 100, space, 1000, 1050);
  expect(near.scrollTop).toBe(1000 + 700 - targetTop(100, space));
  expect(near.extra).toBe(Math.ceil(near.scrollTop - 1050));
  // Never above the top of the page.
  expect(scrollPlan(80, 100, space, 0, 500).scrollTop).toBe(0);
});

it("puts the card at the bottom, or at the top for an item fixed low on the screen", () => {
  const limits = { top: 59, bottom: 591 };
  expect(cardSide({ top: 120, bottom: 500 }, 240, limits)).toBe("bottom");
  // The tab bar at the bottom of the screen.
  expect(cardSide({ top: 777, bottom: 845 }, 240, limits)).toBe("top");
});

it("measures the safe area from CSS, clears the bottom room when the tour ends, and re-measures late", () => {
  const tour = readFileSync(join(__dirname, "../src/components/CoachTour.tsx"), "utf8");
  const place = readFileSync(join(__dirname, "../src/components/tourPlacement.ts"), "utf8");
  expect(place).toMatch(/var\(--nf-safe-top, env\(safe-area-inset-top, 0px\)\)/);
  expect(tour).toMatch(/if \(!tour\) clearTourSpacers\(\)/);
  expect(tour).toMatch(/onLateLayout\(/);
  // Placed again on rotate or resize and once the card's height is known.
  expect(tour).toMatch(/\[current\.target, height, width, cardHeight/);
  // The old placement (32px from the top of the scroll view) is gone.
  expect(tour).not.toMatch(/y - 32/);
});
