// The Timeline page's steps: dated, in order, no placeholders.
import { expect, it } from "@jest/globals";
import { aboutText, timeline } from "../src/config/aboutPages";

it("lists the fifteen steps in order with real dates", () => {
  expect(timeline.map((t) => [t.date, t.title])).toEqual([
    ["October 1", "Received the City’s files and started exploring the data"],
    ["Oct 1–7", "Planned our approach"],
    ["Oct 3–15", "Cleaned the traffic counts"],
    ["Oct 6–22", "Cleaned the crash records"],
    ["Oct 13–31", "Built the road segments"],
    ["Oct 20 – Nov 21", "Wrote the Google Colab notebook"],
    ["October 27", "Started building the Norman Flow app"],
    ["Nov 3–10", "Checked lanes by hand"],
    ["Nov 7–26", "Built the Excel tool"],
    ["November 14", "Agreed how to place crashes"],
    ["November 15", "City answered our questions"],
    ["Nov 21–23", "Ran the rankings"],
    ["November 24", "Final data under the City’s rules"],
    ["Nov 24 – Dec 1", "Built the Power BI dashboard"],
    ["December 3", "Finished building the Norman Flow app"],
  ]);
  expect(timeline.find((t) => t.date === "November 15")?.dateSource).toBe(
    "Email from the City of Norman",
  );
  const text = aboutText(true);
  expect(text).not.toMatch(/Add date|Date not given|Presented to the City/);
  expect(text).toContain("Oct 6–22: Cleaned the crash records.");
});
