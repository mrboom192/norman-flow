// Tour placement: the highlighted item goes in the middle of the free space
// (below the status bar, above the tab bar and home indicator), the card
// sits right next to it (above when there's room, else below) with a 12px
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
  ring,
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

it("puts a short item in the middle with the card right above it", () => {
  const top = targetTop(60, card, space);
  expect(top).toBe(63 + (681 - 60) / 2);
  const place = cardPlacement({ top, bottom: top + 60 }, card, space);
  expect(place.side).toBe("above");
  // 12px between the highlight's outline and the card, never on top of it.
  expect(top - ring - (place.top + card)).toBe(cardGap);
  expect(place.top).toBeGreaterThanOrEqual(space.top);
});

it("moves an item down just enough for the card to fit above it", () => {
  // 350px: centered there'd be no room above, so it sits right under the card.
  const top = targetTop(350, card, space);
  expect(top).toBe(space.top + card + cardGap + ring);
  expect(top + 350 + ring).toBeLessThanOrEqual(space.bottom);
  expect(cardPlacement({ top, bottom: top + 350 }, card, space).side).toBe("above");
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
