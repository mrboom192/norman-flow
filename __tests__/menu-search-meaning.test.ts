// Menu search understands what people mean: phrases, synonyms and typos,
// best 3 with a one-line reason.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { menuIntents, searchMenu } from "../src/services/menuSearch";

// The Menu's items, as the Menu defines them (key, title, section, keywords).
const source = readFileSync(join(__dirname, "../src/components/MenuScreen.tsx"), "utf8");
const items = [
  ...source.matchAll(
    /key: "([^"]+)",[\s\S]{0,220}?section: "([^"]+)",[\s\S]{0,120}?title: (?:"([^"]+)"|[\w.]+),(?:[\s\S]{0,160}?keywords:\s*"([^"]*)")?/g,
  ),
].map((m) => ({ key: m[1], section: m[2], title: m[3] ?? m[1], keywords: m[4] ?? "" }));
const top = (q: string, from = items) => searchMenu(from, q).map((h) => h.item.key);

it("finds the place people mean", () => {
  expect(top("road breaking apart")[0]).toBe("feedback");
  expect(top("pothole")[0]).toBe("feedback");
  expect(top("definitions")[0]).toBe("glossary");
  expect(top("what does V/C mean")[0]).toBe("glossary");
  expect(top("crashes")[0]).toBe("crashes");
  expect(top("upload")[0]).toBe("import");
  expect(top("dark")[0]).toBe("dark");
  expect(top("worst road")[0]).toBe("rankings");
});

it("forgives typos and gives at most 3, each with a reason", () => {
  expect(top("glosary")).toContain("glossary");
  expect(top("watchlist")[0]).toBe("watch");
  const hits = searchMenu(items, "crash data");
  expect(hits.length).toBeLessThanOrEqual(3);
  for (const h of hits) expect(h.reason.length).toBeGreaterThan(5);
  expect(searchMenu(items, "pothole")[0].reason).toBe(
    "Tell the City about road damage, signals or this app.",
  );
});

it("only points to items the person can see", () => {
  // Without Update data (a citizen's Menu), "upload" finds nothing admin-only.
  const citizen = items.filter((i) => i.key !== "import");
  expect(top("upload", citizen)).not.toContain("import");
  // Every intent points at a real Menu item.
  const keys = new Set(items.map((i) => i.key));
  for (const intent of menuIntents)
    expect([intent.key, keys.has(intent.key)]).toEqual([intent.key, true]);
});
