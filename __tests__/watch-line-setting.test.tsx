// The user's watch line: the Watch list, Home card, ward summary, status
// labels, map filter, tours and chat all follow it; it saves, reloads and
// resets to 0.80; over capacity stays at 1.0.
import { beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { buildChatContext } from "../src/analysis/chatContext";
import { homeStats } from "../src/analysis/homeStats";
import { emptyFilters, filterSegments } from "../src/analysis/mapFilters";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { rankSegments } from "../src/analysis/rankings";
import { buildTourContext } from "../src/analysis/tourContext";
import type { Results } from "../src/analysis/types";
import { wardSummary } from "../src/analysis/wardSummary";
import { watchListGroups } from "../src/analysis/watchList";
import { capacityStatus } from "../src/components/decor";
import { WatchLineControl } from "../src/components/WatchLineControl";
import {
  cleanWatchLine,
  parseWatchLine,
  stepWatchLine,
} from "../src/config/watchLine";
import { readAccountPrefs } from "../src/services/cloud/prefs";
import { parseFile } from "../src/services/files";
import { combine, type DatasetFile, useFlow } from "../src/store/useFlow";

jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

let base: DatasetFile[];
let results: Results;
beforeAll(async () => {
  base = await Promise.all(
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
beforeEach(() => {
  useFlow.setState({ watchLine: 0.8, cloudUser: null });
});

it.each([
  [0.8, 5, 1],
  [0.75, 6, 1],
  [0.7, 9, 1],
])("watch line %d: %d roads on the Watch list (%d over capacity)", (line, total, over) => {
  const groups = watchListGroups(results, line);
  expect(groups.total).toBe(total);
  expect(groups.over).toHaveLength(over);
  // Home's card and Ward at a glance (all wards) count the same roads.
  expect(homeStats(results, line).watchList).toBe(total);
  expect(wardSummary(results, "all", "vc", line).watchList).toBe(total);
  // The map's "watch list" filter shows them too.
  const unique = rankSegments(results.segments).vc;
  expect(
    filterSegments(unique, results, { ...emptyFilters, watch: "watch" }, line),
  ).toHaveLength(total);
  // Tours say the number in use.
  expect(buildTourContext(combine(base), results, line)).toMatchObject({
    watchList: total,
    watchLineLabel: line.toFixed(2),
  });
});

it("keeps over capacity at 1.0, and above 1.0 lists only roads at the line", () => {
  expect(capacityStatus(1.06, 1.2)).toBe("over");
  expect(capacityStatus(0.77, 0.75)).toBe("watch");
  expect(capacityStatus(0.77, 0.8)).toBe("room");
  const high = watchListGroups(results, 1.05);
  expect(high.close).toHaveLength(0);
  expect(high.total).toBe(1);
  expect(watchListGroups(results, 1.1).total).toBe(0);
});

it("parses, steps and limits the value", () => {
  expect(parseWatchLine("0.75")).toEqual({ value: 0.75 });
  expect(parseWatchLine(".7")).toEqual({ value: 0.7 });
  expect(parseWatchLine("")).toEqual({ error: "Enter a number." });
  expect(parseWatchLine("abc")).toEqual({ error: "Numbers only." });
  expect(parseWatchLine("2")).toEqual({ error: "Use 0.05 to 1.50." });
  expect(parseWatchLine("0")).toEqual({ error: "Use 0.05 to 1.50." });
  expect(stepWatchLine(0.8, 1)).toBe(0.85);
  expect(stepWatchLine(0.05, -1)).toBe(0.05);
  expect(stepWatchLine(1.5, 1)).toBe(1.5);
});

it("saves and reloads the setting, and syncs it with the account", () => {
  useFlow.setState({ watchLine: 0.75 });
  const { partialize, merge } = useFlow.persist.getOptions();
  const saved = JSON.parse(JSON.stringify(partialize!(useFlow.getState())));
  expect(saved.watchLine).toBe(0.75);
  const reloaded = merge!(saved, { ...useFlow.getState(), watchLine: 0.8 });
  expect(reloaded.watchLine).toBe(0.75);
  // A bad saved value falls back to 0.80.
  expect(merge!({ watchLine: 9 }, useFlow.getState()).watchLine).toBe(0.8);
  expect(cleanWatchLine("0.7")).toBeNull();
  expect(readAccountPrefs({ prefs: { watchLine: 0.7 } }).watchLine).toBe(0.7);
  expect(readAccountPrefs({ prefs: { watchLine: 3 } }).watchLine).toBeUndefined();
});

it("the control steps, rejects bad input, keeps the last good value and resets", async () => {
  await render(<WatchLineControl />);
  await fireEvent.press(screen.getByLabelText("Raise the watch line by 0.05"));
  expect(useFlow.getState().watchLine).toBe(0.85);
  await fireEvent.press(screen.getByLabelText("Lower the watch line by 0.05"));
  await fireEvent.press(screen.getByLabelText("Lower the watch line by 0.05"));
  expect(useFlow.getState().watchLine).toBe(0.75);
  const box = screen.getByLabelText("Watch line V/C, 0.05 to 1.50");
  await fireEvent.changeText(box, "abc");
  expect(screen.getByText("Numbers only. Kept 0.75.")).toBeTruthy();
  expect(useFlow.getState().watchLine).toBe(0.75);
  await fireEvent.changeText(box, "3");
  await fireEvent(box, "blur");
  expect(screen.getByText("Use 0.05 to 1.50. Kept 0.75.")).toBeTruthy();
  expect(useFlow.getState().watchLine).toBe(0.75);
  await fireEvent.changeText(box, "0.7");
  expect(useFlow.getState().watchLine).toBe(0.7);
  expect(
    screen.getByText(
      "Roads at or above this V/C show on the Watch list. Over capacity stays at 1.0.",
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByText("Reset to 0.80"));
  expect(useFlow.getState().watchLine).toBe(0.8);
});

it("tells the chatbot the watch line in use", () => {
  const context = buildChatContext({
    inputs: combine(base),
    results,
    dataset: "x",
    watchLine: 0.75,
  });
  expect(context).toContain(
    "WATCH LINE: set by the user: 0.75; default (the team's suggestion) 0.80.",
  );
  const text = answerQuestion("What is the watch line?", results, {
    inputs: combine(base),
    watchLine: 0.75,
  }).text;
  expect(text).toContain("V/C 0.75 (your setting; the team suggests 0.80)");
  expect(text.match(/^- /gm)).toHaveLength(6);
});
