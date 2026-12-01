// The Timeline page's steps: dated, in order, no placeholders.
import { expect, it } from "@jest/globals";
import { aboutText, timeline } from "../src/config/aboutPages";

it("lists the twelve steps in order with real dates", () => {
  expect(timeline.map((t) => [t.date, t.title])).toEqual([
    ["October 1", "Received the City’s files and started exploring the data"],
    ["Oct 1–7", "Planned our approach"],
    ["Oct 3–15", "Cleaned the traffic counts"],
    ["Oct 6–22", "Cleaned the crash records"],
    ["Oct 13–31", "Built the road segments"],
    ["October 27", "Started building the Norman Flow app"],
    ["Nov 3–10", "Checked lanes by hand"],
    ["November 14", "Agreed how to place crashes"],
    ["November 15", "City answered our questions"],
    ["Nov 16–21", "Ran the rankings tool"],
    ["November 24", "Final data under the City’s rules"],
    ["December 3", "Finished building the Norman Flow app"],
  ]);
  expect(timeline.find((t) => t.date === "November 15")?.dateSource).toBe(
    "Email from the City of Norman",
  );
  const text = aboutText();
  expect(text).not.toMatch(/Add date|Date not given|Presented to the City/);
  expect(text).toContain("Oct 6–22: Cleaned the crash records.");
});
