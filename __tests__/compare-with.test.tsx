// "Compare with …": the tapped road compared with the last other road opened.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import {
  CompareWithButton,
  noteRoadOpened,
} from "../src/components/CompareWith";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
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

const seg = (id: string, road: string, from: string, to: string) => ({
  id,
  road,
  from,
  to,
  index: 1,
  of: 1,
  wards: [4],
  flags: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  useFlow.setState({
    recentRoads: [],
    results: {
      segments: [
        seg("L", "LINDSEY ST", "BERRY RD", "JENKINS AVE"),
        seg("R", "ROBINSON ST", "BERRY RD", "PORTER AVE"),
      ],
      wards: {},
    } as never,
  });
});

it("offers Compare… and the picker when no other road was opened", async () => {
  await render(<CompareWithButton id="R" />);
  await fireEvent.press(screen.getByText("Compare…"));
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/compare",
    params: { a: "R" },
  });
});

it("compares the tapped road with the last road opened", async () => {
  noteRoadOpened("L");
  noteRoadOpened("R");
  expect(useFlow.getState().recentRoads).toEqual(["R", "L"]);
  await render(<CompareWithButton id="R" />);
  const label = "Compare with Lindsey St · Berry Rd → Jenkins Ave";
  await fireEvent.press(screen.getByText(label));
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/compare",
    params: { a: "L", b: "R" },
  });
});

it("words the plain-language line for ranked, tied and unranked roads", () => {
  const { compareLines } = jest.requireActual<
    typeof import("../src/analysis/compareRoads")
  >("../src/analysis/compareRoads");
  expect(
    compareLines(
      { vc: 1, collisions: 5, combined: 2 },
      { vc: 2, collisions: 3, combined: 1 },
    ),
  ).toEqual([
    "Ranks lower on combined across all wards because its collision rank is 2 places worse.",
    "Ranks higher on combined across all wards because its collision rank is 2 places better.",
  ]);
  expect(
    compareLines({ combined: 2 }, {}, "across all wards", [undefined, "collector"]),
  ).toEqual([
    "Ranked #2 on combined across all wards.",
    "Not ranked: collector road (City rule).",
  ]);
  expect(compareLines({ combined: 3 }, { combined: 3 })[0]).toBe(
    "Ties on combined across all wards (#3).",
  );
});
