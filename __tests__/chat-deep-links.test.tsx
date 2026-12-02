// Chatbot buttons open the exact screen set up for the question; names and
// numbers in answers are tappable; "How I got this" opens each real source;
// V/C and crash counts open an explanation with the road's own math.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react-native";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  answerLinks,
  answerSources,
  linkifyText,
  links,
} from "../src/analysis/chatDeepLinks";
import { pageLinks } from "../src/analysis/chatLinks";
import { explainMetric } from "../src/analysis/explainMetric";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { ExplainSheet, openExplain } from "../src/components/ExplainMetric";
import { sources } from "../src/config/aboutPages";
import { dataPages } from "../src/config/dataPages";
import { glossary } from "../src/config/glossary";
import { parseFile } from "../src/services/files";
import { combine, useFlow } from "../src/store/useFlow";

jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

let results: Results;
beforeAll(async () => {
  const base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({
        name,
        bytes: new Uint8Array(
          readFileSync(join(__dirname, "../assets/data/base", name)),
        ),
      })),
      source: "base" as const,
    })),
  );
  results = runPipeline(combine(base));
});
const lindsey = () =>
  results.segments.find(
    (s) => s.road === "LINDSEY ST" && s.from === "BERRY RD",
  )!;

it("opens the hotspot map and the ward's collision list for crash locations", () => {
  const l = answerLinks("Where are the crashes in Ward 5?");
  expect(l[0]).toEqual({
    label: "See Ward 5 crash hotspots",
    path: "/search?layer=hotspots&ward=5",
  });
  expect(l[1]).toEqual({
    label: "Ward 5 collision ranking",
    path: "/ranks?ward=5&list=collisions",
  });
  expect(l.length).toBeLessThanOrEqual(3);
});

it("opens a ward's list and the matching map layer for ranking questions", () => {
  const l = answerLinks("Which road has the highest V/C in Ward 3?");
  expect(l[0]).toEqual({
    label: "Ward 3 V/C ranking",
    path: "/ranks?ward=3&list=vc",
  });
  expect(l.map((x) => x.path)).toContain("/search?layer=vc&ward=3");
  expect(answerLinks("What's #1 across all wards?")[0].path).toBe(
    "/ranks?ward=all&list=combined",
  );
});

it("opens the Glossary at the term, the Watch list, Data pages and the Excel tool", () => {
  expect(answerLinks("What does V/C mean?")[0]).toEqual({
    label: "V/C ratio in the Glossary",
    path: "/about/glossary?term=V%2FC%20ratio",
  });
  const watch = answerLinks("What is the watch line?").map((x) => x.path);
  expect(watch[0]).toBe("/about/glossary?term=Watch%20line");
  expect(watch).toContain("/about/watch");
  expect(answerLinks("Which roads are close to capacity?").map((x) => x.path)).toContain(
    "/about/watch",
  );
  expect(answerLinks("Where do the traffic counts come from?")[0]).toEqual({
    label: "Data: Traffic counts",
    path: "/data/traffic",
  });
  expect(pageLinks("take me to the Excel tool", "", true)[0].path).toBe("/about/excel");
  // App questions keep the guide's button.
  expect(pageLinks("How do I export the rankings?")).toEqual([
    { label: "Open Rankings", path: "/ranks" },
  ]);
});

it("never shows more than 3 buttons", () => {
  for (const q of [
    "Where are the crashes in Ward 5 and which roads are over capacity on the watch list?",
    "What is the V/C ratio and where do traffic counts come from in Ward 2?",
  ])
    expect(pageLinks(q).length).toBeLessThanOrEqual(3);
});

it("every link opens a route that exists, with real terms, sources and stats", () => {
  const route = (path: string) => {
    const p = path.split("?")[0];
    if (p.startsWith("/data/")) return "src/app/data/[topic].tsx";
    if (p === "/ranks") return "src/app/(tabs)/ranks.tsx";
    return `src/app${p}.tsx`;
  };
  const paths = [
    links.ranks(5, "collisions"),
    links.map({ layer: "hotspots", ward: 5 }),
    links.road("x"),
    links.glossary("V/C ratio"),
    links.sources("crashes"),
    links.data("collisions"),
    links.watch,
    links.excel,
  ];
  for (const p of paths)
    expect(existsSync(join(__dirname, "..", route(p)))).toBe(true);
  const rows = [
    ...answerSources({ question: "How many crashes in Ward 5?", answer: "V/C 1.06, 4 lanes, segment" }),
    ...answerSources({ question: "What is the watch line?", answer: "" }),
  ];
  const terms = new Set(glossary.map((g) => g.term));
  const stats = new Set(dataPages.flatMap((d) => d.keyNumbers.map((k) => `${d.id}:${k.stat}`)));
  for (const r of rows) {
    const [p, qs = ""] = r.path.split("?");
    const params = new URLSearchParams(qs);
    if (p === "/about/glossary") expect(terms.has(params.get("term")!)).toBe(true);
    if (p === "/about/sources")
      expect(sources.some((s) => s.id === params.get("source"))).toBe(true);
    if (p.startsWith("/data/") && params.get("stat"))
      expect(stats.has(`${p.slice(6)}:${params.get("stat")}`)).toBe(true);
  }
});

it("lists each source as its own row", () => {
  const rows = answerSources({
    question: "Where are the crashes in Ward 5?",
    answer: "Ward 5's top collision segment has 485 crashes.",
  });
  const text = rows.map((r) => `${r.label}: ${r.place}`);
  expect(text).toContain("Crash count: Data → Collisions");
  expect(text).toContain("Crash records: Sources → City police crash records");
  expect(text).toContain("Ward lines: Sources → City Council ward boundaries");
  expect(rows.find((r) => r.label === "Crash count")!.path).toBe(
    "/data/collisions?stat=collisionsOnRanked",
  );
  expect(rows.find((r) => r.label === "Ward lines")!.path).toBe(
    "/about/sources?source=wards",
  );
});

it("makes road names, wards, pages and numbers in answer text tappable", () => {
  const road = { id: "seg-1", label: "Lindsey St · Berry Rd → Jenkins Ave" };
  const pieces = linkifyText(
    "Lindsey St · Berry Rd → Jenkins Ave has V/C 1.06 and 485 crashes in Ward 4. See the Watch list.",
    [road],
    "collisions",
  );
  expect(pieces).toEqual([
    { text: road.label, path: "/road?id=seg-1" },
    { text: " has V/C " },
    { text: "1.06", explain: { kind: "vc", id: "seg-1" } },
    { text: " and " },
    { text: "485 crashes", explain: { kind: "collisions", id: "seg-1" } },
    { text: " in " },
    { text: "Ward 4", path: "/ranks?ward=4&list=collisions" },
    { text: ". See the " },
    { text: "Watch list", path: "/about/watch" },
    { text: "." },
  ]);
  // A line naming two roads: numbers get the general explanation.
  const two = linkifyText("A has V/C 0.9, B too.", [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
  ]);
  expect(two.find((p) => "explain" in p)).toEqual({
    text: "0.9",
    explain: { kind: "vc", id: undefined },
  });
});

it("explains V/C with the road's own math, and crashes as counts only", () => {
  const s = lindsey();
  const vc = explainMetric("vc", s, 0.8);
  expect(vc.definition).toBe(
    "V/C = highest daily traffic count ÷ road capacity at LOS E.",
  );
  expect(vc.math).toBe("18,075 ÷ 17,100 = 1.06");
  expect(vc.lines.join(" ")).toContain("2-lane arterial");
  expect(vc.lines.join(" ")).toContain("over capacity");
  expect(vc.lines.join(" ")).toContain("watch line (0.80)");
  expect(vc.glossaryTerm).toBe("V/C ratio");
  const crash = explainMetric("collisions", s, 0.8);
  expect(crash.definition).toBe(
    "Police-recorded crashes placed on this segment, 2016–2026.",
  );
  expect(crash.lines[0]).toBe("This road: 485 police-recorded crashes.");
  const all = JSON.stringify([vc, crash]);
  expect(all).not.toMatch(/caus|severit|injur|fatal|danger|unsafe|—/i);
  // A value just under a line shows 3 decimals.
  const near = { ...s, vc: 0.797, maxVolume: 797, capacity: 1000 };
  expect(explainMetric("vc", near, 0.8).math).toBe("797 ÷ 1,000 = 0.797");
});

it("shows the explanation sheet for a tapped number", async () => {
  useFlow.setState({ results });
  await render(<ExplainSheet />);
  await act(async () => openExplain("vc", lindsey().id));
  expect(screen.getByTestId("explain-math")).toHaveTextContent(
    "18,075 ÷ 17,100 = 1.06",
  );
  expect(screen.getByText("More in the Glossary")).toBeTruthy();
});

it("doesn't treat 'top 10 crash segments' as a count, or add a general Menu button", () => {
  const pieces = linkifyText("The top 10 crash segments; 1 crash here.", []);
  expect(pieces.filter((p) => "explain" in p).map((p) => p.text)).toEqual(["1 crash"]);
  for (const q of ["Where are the crashes in Ward 5?", "Where are the most crashes?"])
    expect(pageLinks(q).map((l) => l.path)).not.toContain("/menu");
});
