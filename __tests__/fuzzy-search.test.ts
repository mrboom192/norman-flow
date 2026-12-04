// "Did you mean…?" matching for the street lookup and Menu search.
import { expect, it } from "@jest/globals";
import {
  didYouMean,
  fuzzyScore,
  plainMatch,
  tokens,
} from "../src/services/fuzzy";

const roads = [
  "Lindsey St",
  "12th Ave NE/SE",
  "12th Ave NW/SW",
  "24th Ave NE/SE",
  "Robinson St",
  "Rock Creek Rd",
  "Classen Blvd",
  "SH-9",
  "Main St",
  "Alameda St",
];

it("folds abbreviations and highway spellings", () => {
  expect(tokens("Robinson Street")).toEqual(["robinson", "st"]);
  expect(tokens("Highway 9")).toEqual(["sh", "9"]);
  expect(tokens("48 th Avenue NE")).toEqual(["48th", "ave", "ne"]);
});

it("suggests roads for misspellings, missing suffixes and numbers", () => {
  expect(didYouMean("linsey", roads)[0]).toBe("Lindsey St");
  expect(didYouMean("robinsn st", roads)[0]).toBe("Robinson St");
  expect(didYouMean("12th", roads)).toEqual([
    "12th Ave NE/SE",
    "12th Ave NW/SW",
  ]);
  expect(didYouMean("clasen boulevard", roads)[0]).toBe("Classen Blvd");
  // "Hwy 9" is the same name as SH-9, so the plain search finds it.
  expect(plainMatch("hwy 9", "SH-9")).toBe(true);
  expect(didYouMean("hwy 9", roads)).not.toContain("SH-9");
  expect(didYouMean("lindsey st", roads)).not.toContain("Lindsey St");
  expect(didYouMean("xyzzy", roads)).toEqual([]);
  expect(didYouMean("a", roads).length).toBeLessThanOrEqual(3);
  expect(fuzzyScore("12th", "24th Ave NE/SE")).toBeUndefined();
});

it("suggests menu items", () => {
  const menu = [
    "Glossary",
    "Watch list",
    "Crash reasons",
    "When and where crashes happen",
  ];
  expect(didYouMean("glosary", menu)).toEqual(["Glossary"]);
  expect(didYouMean("wach list", menu)[0]).toBe("Watch list");
});

it("forgives a misspelled street type too (linsey stret → Lindsey St)", () => {
  const { didYouMean } = require("../src/services/fuzzy") as typeof import("../src/services/fuzzy");
  expect(didYouMean("linsey stret", ["LINDSEY ST", "ROBINSON ST"])).toEqual(["LINDSEY ST"]);
  expect(didYouMean("robinsn avenu", ["ROBINSON ST", "LINDSEY ST"])).toEqual(["ROBINSON ST"]);
  // A real other word still doesn't match.
  expect(didYouMean("linsey market", ["LINDSEY ST"])).toEqual([]);
});
