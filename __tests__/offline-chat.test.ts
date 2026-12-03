// The chatbot answers data questions with no connection (airplane mode) and
// when the AI service fails, from the built-in answers and the bundled data.
// Each question gets a specific answer, never "not sure", and the chat shows
// "Offline: answering from the app's data."
import { afterEach, beforeAll, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { segmentLabel } from "../src/analysis/explain";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Inputs, Results } from "../src/analysis/types";
import { askChat, fallbackNote } from "../src/services/aiChat";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

let inputs: Inputs;
let results: Results;
beforeAll(async () => {
  const files = await Promise.all(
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
  inputs = combine(files);
  results = runPipeline(inputs);
});

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

const notSure = /not sure|don’t know that one|couldn’t find|won’t guess/i;
const road = (name: string, from: string) =>
  results.segments.find((s) => s.road === name && s.from === from)!;

type Check = { question: string; expect: (text: string) => void };
const checks: Check[] = [
  {
    question: "what's #1 in Ward 2?",
    expect: (text) => {
      // All three lists, each with its own #1.
      expect(text).toMatch(/^#1 in Ward 2 on each list:/);
      for (const kind of ["combined", "vc", "collisions"] as const) {
        expect(text).toContain(segmentLabel(results.wards[2][kind][0]));
      }
      expect(text).toMatch(/Combined:[\s\S]*V\/C ratio:[\s\S]*Collisions:/);
    },
  },
  {
    question: "why does Robinson St rank above Main St?",
    expect: (text) => {
      expect(text).toContain("Score = V/C rank + collision rank");
      // Both roads, segment by segment, with their ranks and scores.
      expect(text).toMatch(/Robinson St: \d+ of \d+ segments ranked/);
      expect(text).toMatch(/Main St: \d+ of \d+ segments ranked/);
      expect(text).toContain(segmentLabel(road("ROBINSON ST", "BERRY RD")));
      expect(text).toContain(segmentLabel(road("MAIN ST", "24TH AVE NW/SW")));
      expect(text).toMatch(/V\/C rank \d+ \+ collision rank \d+/);
      expect(text).toMatch(/Robinson St’s best segment, .* ranks above Main St’s best/);
    },
  },
  {
    question: "what's over capacity?",
    expect: (text) => {
      expect(text).toContain("over capacity (V/C 1.0 or higher)");
      expect(text).toContain(segmentLabel(road("LINDSEY ST", "BERRY RD")));
      expect(text).toContain("V/C 1.06");
    },
  },
  {
    question: "what's on the watch list?",
    expect: (text) => {
      const over = results.segments.filter(
        (s) => s.rankable && (s.vc ?? 0) >= 0.8,
      );
      expect(text).toContain(`${over.length} segments are on the watch list (V/C 0.80 or higher)`);
      for (const s of over) expect(text).toContain(segmentLabel(s));
      expect(text).toContain("(over capacity)");
    },
  },
  {
    question: "how many crashes on Lindsey St?",
    expect: (text) => {
      const lindsey = road("LINDSEY ST", "BERRY RD");
      expect(text).toMatch(/^Lindsey St has \d+ segments/);
      expect(text).toContain(
        `${segmentLabel(lindsey)}: ${lindsey.collisions!.toLocaleString("en-US")} crashes`,
      );
      expect(text).toContain("Crashes 2016–Aug 2026");
      expect(text).toContain("aren’t added together");
    },
  },
  {
    question: "what is V/C?",
    expect: (text) => {
      expect(text).toMatch(/V\/C is the highest .* daily traffic volume divided by the road’s LOS E capacity/);
    },
  },
  {
    question: "how is the combined score calculated?",
    expect: (text) => {
      expect(text).toContain("Combined score = V/C rank + collision rank");
      expect(text).toContain("The lowest score ranks first");
    },
  },
  {
    question: "who made this app?",
    expect: (text) => {
      expect(text).toContain("LINGGO Analytics & Consulting");
    },
  },
];

const ask = (question: string, extra: Partial<Parameters<typeof askChat>[0]>) =>
  askChat({
    question,
    history: [],
    context: "",
    results,
    data: { inputs },
    url: "https://example.invalid/chat",
    ...extra,
  });

describe("offline (airplane mode)", () => {
  it.each(checks)("$question", async ({ question, expect: check }) => {
    const fetch = jest.fn(() => {
      throw new Error("no network");
    });
    global.fetch = fetch as unknown as typeof global.fetch;
    const answer = await ask(question, { offline: true });
    // No request is even tried.
    expect(fetch).not.toHaveBeenCalled();
    expect(answer.mode).toBe("basic");
    expect(answer.text).not.toMatch(notSure);
    check(answer.text);
  });
});

describe("the AI service fails", () => {
  it.each(checks)("$question", async ({ question, expect: check }) => {
    global.fetch = jest.fn(async () => new Response("unavailable", { status: 503 })) as unknown as typeof global.fetch;
    const answer = await ask(question, {});
    expect(answer.mode).toBe("basic");
    expect(answer.text).not.toMatch(notSure);
    check(answer.text);
  });

  it("falls back when the request throws (a dropped connection)", async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof global.fetch;
    const answer = await ask("what's over capacity?", {});
    expect(answer.mode).toBe("basic");
    expect(answer.text).toContain("V/C 1.06");
  });
});

it("shows the offline note when it falls back", () => {
  expect(fallbackNote.offline).toBe("Offline: answering from the app’s data.");
  expect(fallbackNote.ai).toBe("AI unavailable: answering from the app’s data.");
  const chat = readFileSync(join(__dirname, "../src/app/(tabs)/chat.tsx"), "utf8");
  // The app's offline flag skips the AI request; the note says which.
  expect(chat).toMatch(/const offline = useFlow\.getState\(\)\.online === false;/);
  expect(chat).toMatch(/askChat\(\{[\s\S]{0,120}offline,/);
  expect(chat).toContain("{fallbackNote[fallback]}");
  expect(chat).not.toContain("AI unavailable, showing basic answers.");
});
