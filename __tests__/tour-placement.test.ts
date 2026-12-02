// Tour placement: the highlighted item goes in the middle of the free space
// (below the status bar, above the tab bar and home indicator), the card
// sits right next to it (below an item in the upper half, above one in the
// lower half, else wherever it fits) with a 12px
// gap and an arrow, and an item too tall to fit with the card shows its top.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  arrowLeft,
  cardGap,
  cardPlacement,
  edgePad,
  fitsWithCard,
  freeSpace,
  iphoneStatusBar,
  placementProblems,
  replaceCard,
  ring,
  safeGap,
  scrollPlan,
  targetTop,
} from "../src/components/tourPlacement";

// An iPhone: 47px status bar; the tab bar starts at 760px.
const space = freeSpace(47, 760);
const card = 240;

it("keeps 16px from the status bar and the tab bar, and 12px between the highlight and the card", () => {
  expect([edgePad, cardGap, ring]).toEqual([16, 12, 9]);
  expect(space).toEqual({ top: 63, bottom: 744 });
});

it("puts a short item in the middle with the card right below it, arrow up", () => {
  const top = targetTop(60, card, space);
  expect(top).toBe(63 + (681 - 60) / 2);
  const place = cardPlacement({ top, bottom: top + 60 }, card, space);
  expect(place.side).toBe("below");
  // 12px between the highlight's outline and the card, never on top of it.
  expect(place.top - (top + 60 + ring)).toBe(cardGap);
  expect(place.top + card).toBeLessThanOrEqual(space.bottom);
});

it("moves an item up just enough for the card to fit below it", () => {
  // 350px: centered there'd be no room below, so it sits right above the card.
  const top = targetTop(350, card, space);
  expect(top).toBe(space.bottom - card - cardGap - ring - 350);
  expect(top - ring).toBeGreaterThanOrEqual(space.top);
  expect(cardPlacement({ top, bottom: top + 350 }, card, space).side).toBe("below");
});

it("shows the top of an item too tall to fit with the card, card below", () => {
  expect(fitsWithCard(600, card, space)).toBe(false);
  const top = targetTop(600, card, space);
  expect(top).toBe(space.top + ring);
  const place = cardPlacement({ top, bottom: top + 600 }, card, space);
  expect(place).toEqual({ side: "below", top: space.bottom - card });
});

it("puts the card right above an item fixed at the bottom (the tab bar), never at the far end", () => {
  const place = cardPlacement({ top: 777, bottom: 845 }, card, space);
  expect(place.side).toBe("above");
  expect(place.top).toBe(777 - ring - cardGap - card);
  // An item near the top that can't move: the card right below it.
  const top = cardPlacement({ top: 70, bottom: 120 }, card, space);
  expect(top).toEqual({ side: "below", top: 120 + ring + cardGap });
});

it("points the arrow at the item's middle, kept on the card", () => {
  expect(arrowLeft(100, 200, 16, 358)).toBe(134);
  expect(arrowLeft(0, 10, 16, 358)).toBe(24);
  expect(arrowLeft(380, 390, 16, 358)).toBe(334);
});

it("scrolls by the difference, and asks for room when the page is too short", () => {
  const plan = scrollPlan(20, 60, card, space, 1000, 5000);
  expect(plan.scrollTop).toBe(1000 + 20 - targetTop(60, card, space));
  expect(plan.extra).toBe(0);
  const near = scrollPlan(700, 60, card, space, 1000, 1050);
  expect(near.extra).toBe(Math.ceil(near.scrollTop - 1050));
  expect(scrollPlan(100, 60, card, space, 0, 500).scrollTop).toBe(0);
});

it("waits for the page to settle, watches scrolls and size changes, and clears the room when the tour ends", () => {
  const tour = readFileSync(join(__dirname, "../src/components/CoachTour.tsx"), "utf8");
  const place = readFileSync(join(__dirname, "../src/components/tourPlacement.ts"), "utf8");
  expect(place).toMatch(/var\(--nf-safe-top, env\(safe-area-inset-top, 0px\)\)/);
  expect(place).toMatch(/env\(safe-area-inset-bottom, 0px\)/);
  expect(place).toMatch(/aria-label="Main sections"/);
  // No page-wide scans (they made map steps lag).
  expect(place).not.toMatch(/querySelectorAll<HTMLElement>\("body \*"\)/);
  expect(tour).toMatch(/whenSettled\(el/);
  expect(tour).toMatch(/watchTarget\(el, measure\)/);
  expect(tour).toMatch(/if \(!tour\) clearTourSpacers\(\)/);
  expect(tour).toMatch(/tour-arrow-/);
});

it("moves an item near the top of a short page up, with the card below, when the card can't go above", () => {
  // The item starts 218px down at the top of the page (it can't move lower)
  // and is too tall for the card to fit under it there.
  const plan = scrollPlan(218, 484, card, space, 0, 2000);
  expect(plan.scrollTop).toBe(218 - (space.top + ring));
  const top = 218 - plan.scrollTop;
  const place = cardPlacement({ top, bottom: top + 484 }, card, space);
  expect(place.side).toBe("below");
  expect(place.top + card).toBeLessThanOrEqual(space.bottom);
  // A short item at the top stays put; the card just goes below it.
  expect(scrollPlan(100, 60, card, space, 0, 2000).scrollTop).toBe(0);
});

it("never puts the card above the status bar + 8px, even for an item at the very top", () => {
  // iPhone Safari: the Rankings list picker sits right under the header.
  const safari = freeSpace(iphoneStatusBar, 760);
  for (const item of [
    { top: 70, bottom: 120 },
    { top: 120, bottom: 170 },
    { top: 300, bottom: 350 },
    { top: 777, bottom: 845 },
  ]) {
    for (const h of [180, 240, 360]) {
      const place = cardPlacement(item, h, safari);
      expect(place.top).toBeGreaterThanOrEqual(iphoneStatusBar + safeGap);
    }
  }
  // The item at the top of the page: card below it, arrow pointing up.
  expect(cardPlacement({ top: 120, bottom: 170 }, 240, safari).side).toBe("below");
});

it("finds a card that covers its target or sits under the status bar, and re-places it", () => {
  const hl = { top: 100, bottom: 160, left: 10, right: 380 };
  const width = { left: 16, right: 374 };
  expect(placementProblems({ top: 40, bottom: 280, ...width }, hl, 47)).toEqual([
    "card under the status bar",
    "card covers its target",
  ]);
  expect(placementProblems({ top: 172, bottom: 412, ...width }, hl, 47)).toEqual([]);
  const again = replaceCard(
    { top: 109, bottom: 151, left: 10, right: 380 },
    240,
    space,
    { top: 40, bottom: 280, ...width },
  );
  expect(again).toEqual({ side: "below", top: 151 + ring + cardGap });
  // Nowhere to put it: null (logged in development builds).
  expect(replaceCard({ top: 200, bottom: 600, left: 0, right: 390 }, 240, space, { top: 0, bottom: 240, ...width })).toBeNull();
});

it("checks every placement in the tour and logs a warning in development builds", () => {
  const tour = readFileSync(join(__dirname, "../src/components/CoachTour.tsx"), "utf8");
  const place = readFileSync(join(__dirname, "../src/components/tourPlacement.ts"), "utf8");
  expect(tour).toMatch(/placementProblems\(cardBox\(place\.top\)/);
  expect(tour).toMatch(/replaceCard\(/);
  expect(tour).toMatch(/if \(!__DEV__/);
  // iPhone Safari reports no top inset: the status bar is kept clear anyway.
  expect(place).toMatch(/iphoneSafariTop\(\)/);
});
