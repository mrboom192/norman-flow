// Traffic counts and crashes cover different years (fiscal count years
// FY19, FY21, FY23, FY25, FY26; police crash records 2016 through Aug 11, 2026), so they're named
// apart everywhere: "Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026".
import { expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion, fillFaq } from "../src/analysis/chat";
import { buildChatContext } from "../src/analysis/chatContext";
import { bundledCountYears, countYearsLong, countYearsText, crashRangeText, dataYearsText } from "../src/analysis/dataYears";
import { fillGlossary, glossary } from "../src/config/glossary";
import { faqs } from "../src/config/faq";
import { describeDataset, rankingYearsLabel } from "../src/services/dataset";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const label = "Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026";
const src = (f: string) => readFileSync(join(__dirname, "../src", f), "utf8");

it("names count years and crash dates apart", () => {
  expect(dataYearsText()).toBe(label);
  // Count years aren't consecutive: listed, never a range.
  expect(countYearsText([2019, 2027, 2021])).toBe("FY19, FY21, FY27");
  expect(countYearsText()).toBe("FY19, FY21, FY23, FY25, FY26");
  expect(countYearsLong()).toBe("5 count years: FY19, FY21, FY23, FY25, FY26");
  expect(countYearsLong([...bundledCountYears, 2027])).toBe("6 count years: FY19, FY21, FY23, FY25, FY26, FY27");
  expect(dataYearsText([...bundledCountYears, 2027])).toBe("Traffic counts FY19, FY21, FY23, FY25, FY26, FY27 · Crashes 2016–Aug 2026");
  expect(crashRangeText(["2016-01-01", "2027-03-02T10:00"])).toBe("2016–Mar 2027");
  expect(crashRangeText(["2016-01-01", "2025-12-31"])).toBe("2016–2025");
  expect(rankingYearsLabel([])).toBe(label);
});

it("uses it in the banner, How it works, the score page and the glossary", () => {
  const files: never[] = [];
  expect(describeDataset({ official: true } as never, files).viewing).toBe(`Current rankings · ${label}`);
  expect(src("components/MenuScreen.tsx")).toMatch(/group === "how-it-works" && <DataYearsLine \/>/);
  const score = src("app/about/score.tsx");
  expect(score).toContain("<DataYearsLine />");
  expect(score).not.toMatch(/2016 to 2026/);
  const text = (term: string) => fillGlossary(glossary.find((g) => g.term === term)!.definition, undefined);
  expect(text("Collision / crash")).toContain("Crashes 2016–Aug 2026");
  expect(text("Collision / crash")).toContain("FY19, FY21, FY23, FY25, FY26");
  expect(text("Fiscal year (FY)")).toContain("Traffic counts FY19, FY21, FY23, FY25, FY26");
  expect(text("Fiscal year (FY)")).toContain("Crashes 2016–Aug 2026");
});

it("uses it in the chatbot", () => {
  const sources = faqs.find((f) => f.question === "Where does the data come from?")!;
  const filled = fillFaq(sources.answer, null);
  expect(filled).toContain("count years FY19, FY21, FY23, FY25, FY26");
  expect(filled).toContain("2016–Aug 2026");
  expect(answerQuestion("Why does the banner say FY19, FY21, FY23, FY25, FY26 when crashes start in 2016?", null).text).toContain(label);
  expect(answerQuestion("why do the count years and crash years differ?", null).text).toContain(label);
  // The cause question still gets its own answer.
  expect(answerQuestion("Why do crashes happen on Lindsey St?", null).text).toMatch(/not to analyze or guess the cause/);
  const context = buildChatContext({ inputs: { segments: [], wards: [], traffic: [], collisions: [] } as never, results: null, dataset: "" });
  expect(context).toContain(`DATA YEARS: ${label}.`);
  // No crash range written as one with the count years anywhere in src/.
  expect(src("config/faq.ts")).not.toMatch(/through FY26\.|\(2016 to 2026\)/);
});

it("never shows the count years as a range anywhere", () => {
  const { readdirSync, statSync } = require("node:fs");
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|js|json)$/.test(f)) files.push(p);
    }
  };
  walk(join(__dirname, "../src"));
  walk(join(__dirname, "../proxy/src"));
  for (const f of files) {
    const text = readFileSync(f, "utf8").replace(/never as a range like \\?"FY19–FY26\\?"/g, "");
    expect([f, /FY\d{2}\s*(?:–|-|to)\s*FY\d{2}/.test(text)]).toEqual([f, false]);
  }
});
