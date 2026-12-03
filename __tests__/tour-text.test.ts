// Tour steps say what the user can do or learn, in 1–2 short sentences,
// with no notes about how the screen was built.
import { expect, it } from "@jest/globals";
import type { TourContext } from "../src/analysis/tourContext";
import { stepText, tourSteps } from "../src/config/tours";

const ctx: TourContext = {
  segments: 383,
  ranked: 119,
  overCapacity: ["Lindsey St (Berry Rd → Jenkins Ave)"],
  watchList: 5,
  topCombined: ["12th Ave NE/SE (Alameda St → Robinson St)"],
  recommendations: [
    { title: "Review the top-ranked segments first", basedOn: "x" },
    { title: "Re-count traffic where it matters", basedOn: "y" },
  ],
  cleaning: { raw: 23595, placed: 17981, percent: 76 },
} as unknown as TourContext;

const sentences = (text: string) =>
  text
    .replace(/\b(?:St|Ave|Rd|Blvd|Dr|vs|e\.g|i\.e)\./g, "$&".replace(".", ""))
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“])/)
    .filter((s) => s.trim()).length;

it("keeps every step to two short sentences", () => {
  for (const [mode, steps] of Object.entries(tourSteps))
    for (const step of steps) {
      const text = stepText(step.body, ctx);
      expect([mode, step.title, sentences(text) <= 2]).toEqual([
        mode,
        step.title,
        true,
      ]);
      // The presentation tour's Layers step lists every layer (team wording).
      const limit = mode === "presentation" && step.title === "The full map" ? 210 : 180;
      expect([mode, step.title, text.length <= limit]).toEqual([
        mode,
        step.title,
        true,
      ]);
    }
});

it("leaves out notes about how screens were built", () => {
  const all = Object.values(tourSteps)
    .flat()
    .map((s) => stepText(s.body, ctx))
    .join("\n");
  expect(all).not.toMatch(
    /stay above it|status pill|chips? you can remove|data chip|red pill|sits right above|Page X of Y|newest first|tab bar hides|centered on Norman/i,
  );
});
