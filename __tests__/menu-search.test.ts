import { expect, it } from "@jest/globals";
import { matchesQuery } from "../src/services/menuSearch";

const item = {
  title: "Colorblind-friendly colors",
  subtitle:
    "Uses colors that people with red-green color blindness can tell apart.",
  section: "Appearance",
  keywords: "color blind accessibility",
};

it("matches every typed word in any field, ignoring case and accents", () => {
  expect(matchesQuery(item, "")).toBe(true);
  expect(matchesQuery(item, "COLOR")).toBe(true);
  expect(matchesQuery(item, "blind appearance")).toBe(true);
  expect(matchesQuery(item, "accessib")).toBe(true);
  expect(matchesQuery(item, "blind map")).toBe(false);
  expect(matchesQuery({ title: "Chloé Li", section: "About" }, "chloe")).toBe(
    true,
  );
  expect(
    matchesQuery({ title: "What’s strong", section: "About" }, "whats"),
  ).toBe(true);
  expect(matchesQuery({ title: "V/C ratio", section: "Glossary" }, "v/c")).toBe(
    true,
  );
});
