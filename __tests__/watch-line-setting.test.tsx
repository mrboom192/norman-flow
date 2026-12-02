// The watch line: 0.80 for everyone, except a City admin's own setting, which
// only changes that admin's view. The Watch list, Home card, ward summary,
// status labels, map filter, tours and chat all follow the line in use; over
// capacity stays at 1.0.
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
import { parseFile } from "../src/services/files";
import {
  combine,
  type DatasetFile,
  effectiveWatchLine,
  useFlow,
} from "../src/store/useFlow";

jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
// A fake Supabase client: records profile updates (the database rules
// themselves are tested in supabase-rls.test.ts).
const updates: { table: string; values: unknown; where: [string, unknown] }[] =
  [];
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => ({
    from: (table: string) => ({
      update: (values: unknown) => ({
        eq: async (column: string, value: unknown) => {
          updates.push({ table, values, where: [column, value] });
          return { error: null };
        },
      }),
    }),
  }),
}));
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
const admin = (watchLine: number | null) => ({
  id: "a",
  email: "admin@example.test",
  username: "admin",
  role: "admin" as const,
  watchLine,
});
beforeEach(() => {
  useFlow.setState({ cloudUser: null });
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
  // The tour context follows the line in use (tour text itself has no numbers).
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

it("is 0.80 for guests and non-admins; an admin's line changes only their view", () => {
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.8);
  // A non-admin with a value somehow in their profile still sees 0.80.
  useFlow.setState({
    cloudUser: { ...admin(0.7), role: "user" },
  });
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.8);
  useFlow.setState({ cloudUser: admin(0.7) });
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.7);
  // Someone else (another device, another account): the default.
  expect(effectiveWatchLine({ cloudUser: null })).toBe(0.8);
  expect(
    effectiveWatchLine({ cloudUser: { id: "u", email: "u@example.test", role: "user" } }),
  ).toBe(0.8);
  // Nothing about the watch line is saved on the device or in account prefs.
  const { partialize } = useFlow.persist.getOptions();
  expect(JSON.stringify(partialize!(useFlow.getState()))).not.toMatch(/watchLine/);
  expect(cleanWatchLine("0.7")).toBeNull();
});

it("shows the control to admins only", async () => {
  const view = await render(<WatchLineControl />);
  expect(screen.queryByTestId("watch-line-control")).toBeNull();
  useFlow.setState({ cloudUser: { ...admin(null), role: "user" } });
  await view.rerender(<WatchLineControl />);
  expect(screen.queryByTestId("watch-line-control")).toBeNull();
  useFlow.setState({ cloudUser: admin(null) });
  await view.rerender(<WatchLineControl />);
  expect(screen.getByTestId("watch-line-control")).toBeTruthy();
  expect(
    screen.getByText(/Only changes your view\. Everyone else sees 0\.80\./),
  ).toBeTruthy();
});

it("the admin control steps, rejects bad input, keeps the last good value and resets", async () => {
  useFlow.setState({ cloudUser: admin(null) });
  await render(<WatchLineControl />);
  await fireEvent.press(screen.getByLabelText("Raise the watch line by 0.05"));
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.85);
  await fireEvent.press(screen.getByLabelText("Lower the watch line by 0.05"));
  await fireEvent.press(screen.getByLabelText("Lower the watch line by 0.05"));
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.75);
  const box = screen.getByLabelText("Watch line V/C, 0.05 to 1.50");
  await fireEvent.changeText(box, "abc");
  expect(screen.getByText("Numbers only. Kept 0.75.")).toBeTruthy();
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.75);
  await fireEvent.changeText(box, "3");
  await fireEvent(box, "blur");
  expect(screen.getByText("Use 0.05 to 1.50. Kept 0.75.")).toBeTruthy();
  await fireEvent.changeText(box, "0.7");
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.7);
  await fireEvent.press(screen.getByText("Reset to 0.80"));
  expect(effectiveWatchLine(useFlow.getState())).toBe(0.8);
  // Saved to the admin's own profile row, and only that column.
  expect(updates.at(-1)).toEqual({
    table: "profiles",
    values: { watch_line: null },
    where: ["user_id", "a"],
  });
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
