// The City's brief: ranked lists by ward first (all wards together only for
// reference), and notes on the data instead of "recommendations".
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cityRules } from "../src/analysis/chatContext";
import { appGuideText } from "../src/config/appGuide";
import { menuGroups } from "../src/config/menuGroups";
import { notesIntro } from "../src/config/insightPages";
import { stepText, tourSteps } from "../src/config/tours";
import { useFlow } from "../src/store/useFlow";

const ctx = {
  segments: 383,
  ranked: 119,
  overCapacity: ["Lindsey St"],
  watchList: 5,
  topCombined: ["12th Ave NE/SE"],
  recommendations: [
    { title: "Review the top of each ward’s list first", basedOn: "x" },
  ],
  cleaning: { raw: 23595, placed: 17981, percent: 76 },
} as never;
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("pickers list Wards 1–8 first and all wards last, for reference", () => {
  const ranks = read("src/app/(tabs)/ranks.tsx");
  expect(ranks).toMatch(/\[1, 2, 3, 4, 5, 6, 7, 8, "all"\] as const/);
  expect(ranks).toMatch(/"All wards \(for reference\)"/);
  expect(read("src/app/glance.tsx")).toMatch(
    /\[1, 2, 3, 4, 5, 6, 7, 8, "all"\][\s\S]*All wards \(for reference\)/,
  );
  const layers = read("src/components/DataLayers.tsx");
  expect(layers.indexOf("Ward ${w}")).toBeLessThan(
    layers.indexOf("All wards (for reference)"),
  );
  expect(ranks + layers + read("src/app/glance.tsx")).not.toMatch(
    /label: "Citywide"|\? "Citywide"\s*:\s*`Ward/,
  );
});

it("opens on Ward 1 the first time: Rankings, Home's card and the map", () => {
  const s = useFlow.getState();
  expect(s.ward).toBe(1);
  expect(s.rankCitywide).toBe(false);
  expect(s.mapScopeWard).toBe(1);
  expect(read("src/app/(tabs)/index.tsx")).not.toMatch(/ward: "all"/);
});

it("Key findings lists each ward's top road first and all wards last", () => {
  const page = read("src/app/about/findings.tsx");
  const ward = page.indexOf('title="Top road in each ward');
  expect(ward).toBeGreaterThan(0);
  expect(ward).toBeLessThan(page.indexOf('title="Over capacity (V/C'));
  expect(page.indexOf('title="#1 across all wards')).toBeGreaterThan(ward);
  expect(page).not.toMatch(/#1 citywide/);
});

it("calls them our ideas on the data, never recommendations", () => {
  const group = menuGroups.find((g) => g.id === "recommendations")!;
  expect([group.title, group.summary]).toEqual([
    "Our ideas: improving the data",
    "A few points on better data behind the lists",
  ]);
  expect(notesIntro).toBe(
    "A few ideas for improving the data behind the ranked lists. They aren’t project recommendations.",
  );
  expect(read("src/app/about/recommendations.tsx")).toMatch(
    /title="Our ideas" intro=\{notesIntro\}/,
  );
  const tours = Object.values(tourSteps)
    .flat()
    .map(
      (s) =>
        `${s.title} ${typeof s.body === "string" ? s.body : stepText(s.body, ctx)}`,
    )
    .join("\n");
  expect(tours).not.toMatch(/recommend/i);
  expect(tours).not.toMatch(/citywide/i);
  // Search can still find the page by the old word.
  expect(read("src/components/MenuScreen.tsx")).toMatch(
    /title: "Our ideas: improving the data",[\s\S]{0,200}keywords: "recommendations/,
  );
  // The chatbot leads with wards and never calls the notes recommendations.
  const rules = cityRules.join(" ");
  expect(rules).toMatch(/Lead with the ward lists/);
  expect(rules).toMatch(/Never call anything a recommendation/);
  expect(read("proxy/src/index.js")).toMatch(
    /Never call anything a recommendation/,
  );
  expect(appGuideText()).toMatch(/Our ideas: improving the data/);
});
