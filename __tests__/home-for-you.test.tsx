// Home's ward shortcuts and "For you" (pins and recently viewed): the rules,
// the empty and hidden states, opening a ward's Combined list, and the
// account table with row-level security.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { router } from "expo-router";
import {
  addPin,
  maxPins,
  movePin,
  normalizePins,
  noteRecent,
  removePin,
} from "../src/analysis/homePrefs";
import { homePrefsTableSql } from "../src/services/cloud/homePrefs";
import { noteRoadPage, togglePin } from "../src/services/homePins";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ForYou, WardShortcuts } =
  require("../src/components/ForYou") as typeof import("../src/components/ForYou");

const road = (id: string, road: string, from: string, to: string) =>
  ({ id, road, from, to, wards: [1] }) as never;

beforeEach(() => {
  jest.mocked(router.navigate).mockClear();
  useFlow.setState({
    homePins: [],
    recentViews: [],
    forYouHidden: false,
    results: {
      segments: [
        road("A", "LINDSEY ST", "BERRY RD", "JENKINS AVE"),
        road("B", "MAIN ST", "BERRY RD", "PORTER AVE"),
        road("C", "ROBINSON ST", "BERRY RD", "PORTER AVE"),
        road("D", "GRAY ST", "PICKARD AVE", "ACRES ST"),
      ],
    } as never,
  });
});

it("keeps at most six pins with no duplicates, and moves them", () => {
  let pins = addPin([], { type: "road", id: "A" })!;
  expect(addPin(pins, { type: "road", id: "A" })).toEqual(pins);
  for (let w = 1; w <= 5; w++) pins = addPin(pins, { type: "ward", ward: w })!;
  expect(pins).toHaveLength(maxPins);
  expect(addPin(pins, { type: "ward", ward: 6 })).toBeNull();
  expect(movePin(pins, 1, -1)[0]).toEqual({ type: "ward", ward: 1 });
  expect(removePin(pins, { type: "road", id: "A" })).toHaveLength(5);
  expect(
    normalizePins([
      { type: "ward", ward: 9 },
      { type: "road" },
      "x",
      { type: "road", id: "A" },
      { type: "road", id: "A" },
    ]),
  ).toEqual([{ type: "road", id: "A" }]);
});

it("keeps the last three road pages, newest first", () => {
  expect(noteRecent(["A", "B", "C"], "D")).toEqual(["D", "A", "B"]);
  expect(noteRecent(["A", "B", "C"], "B")).toEqual(["B", "A", "C"]);
  noteRoadPage("A");
  noteRoadPage("B");
  noteRoadPage("C");
  noteRoadPage("D");
  expect(useFlow.getState().recentViews).toEqual(["D", "C", "B"]);
});

it("doesn't show For you when nothing is pinned or viewed, or when hidden", async () => {
  await render(<ForYou />);
  expect(screen.queryByText("For you")).toBeNull();
  useFlow.setState({ recentViews: ["A"], forYouHidden: true });
  await render(<ForYou />);
  expect(screen.queryByText("For you")).toBeNull();
});

it("lists pins and recently viewed roads as road · From → To rows", async () => {
  togglePin({ type: "road", id: "B" });
  togglePin({ type: "ward", ward: 4 });
  useFlow.setState({ recentViews: ["A"] });
  await render(<ForYou />);
  expect(screen.getByText("For you")).toBeTruthy();
  expect(screen.getByText("Pinned")).toBeTruthy();
  expect(screen.getByText("Main St · Berry Rd → Porter Ave")).toBeTruthy();
  expect(screen.getByText("Ward 4 rankings")).toBeTruthy();
  expect(screen.getByText("Recently viewed")).toBeTruthy();
  expect(screen.getByText("Lindsey St · Berry Rd → Jenkins Ave")).toBeTruthy();
  await fireEvent.press(screen.getByText("Ward 4 rankings"));
  expect(useFlow.getState().ward).toBe(4);
  expect(useFlow.getState().rankFocus).toMatchObject({
    ward: 4,
    kind: "combined",
  });
  expect(router.navigate).toHaveBeenCalledWith("/ranks");
});

it("the ⋯ menu hides the section and clears recently viewed", async () => {
  useFlow.setState({
    recentViews: ["A"],
    homePins: [{ type: "ward", ward: 2 }],
  });
  await render(<ForYou />);
  await fireEvent.press(screen.getByLabelText("For you options"));
  await fireEvent.press(screen.getByText("Clear recently viewed"));
  expect(useFlow.getState().recentViews).toEqual([]);
  await fireEvent.press(screen.getByLabelText("For you options"));
  await fireEvent.press(screen.getByText("Hide from Home"));
  expect(useFlow.getState().forYouHidden).toBe(true);
});

it("ward chips open that ward's Combined ranking", async () => {
  await render(<WardShortcuts />);
  expect(screen.getByText("Rankings by ward")).toBeTruthy();
  for (let w = 1; w <= 8; w++)
    expect(screen.getByText(`Ward ${w}`)).toBeTruthy();
  await fireEvent.press(screen.getByText("Ward 7"));
  expect(useFlow.getState().ward).toBe(7);
  expect(useFlow.getState().rankFocus).toMatchObject({
    ward: 7,
    kind: "combined",
  });
});

it("saves to an account table with row-level security, and on the device", () => {
  expect(homePrefsTableSql).toMatch(/enable row level security/);
  for (const action of ["select", "insert", "update", "delete"])
    expect(homePrefsTableSql).toMatch(
      new RegExp(
        `for ${action} to authenticated[\\s\\S]*?auth\\.uid\\(\\) = user_id`,
      ),
    );
  const schema = readFileSync(
    join(__dirname, "../supabase/schema.sql"),
    "utf8",
  );
  expect(schema).toContain("create table if not exists public.home_prefs");
  const store = readFileSync(
    join(__dirname, "../src/store/useFlow.ts"),
    "utf8",
  );
  for (const key of ["homePins", "recentViews", "forYouHidden"])
    expect(store).toMatch(new RegExp(`${key}: s\\.${key},`));
});
