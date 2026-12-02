// The /landing page shows the 24 ward lists from "Norman Ward Rankings (24
// Lists).xlsx" as they are, and they agree with the app's own rankings: same
// segments, ranks (ties included), V/C, crash counts and combined scores in
// every ward and list. It stands apart from the app and links into it.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { join } from "node:path";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { RankKind, Results } from "../src/analysis/types";
import Landing from "../src/app/landing";
import { landingWards } from "../src/config/landing";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: jest.fn() },
}));
jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("../src/services/bundledFiles", () => ({
  wardRankingsXlsx: { name: "x.xlsx", label: "x.xlsx", module: 1, mimeType: "x" },
}));
jest.mock("../src/components/OpenFileButton", () => ({
  OpenFileButton: () => null,
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

let results: Results;
beforeAll(async () => {
  const base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({
        name,
        bytes: new Uint8Array(readFileSync(join(__dirname, "../assets/data/base", name))),
      })),
      source: "base" as const,
    })),
  );
  results = runPipeline(combine(base));
});

it("has 8 wards with three lists each: 24 lists", () => {
  expect(landingWards.map((w) => w.ward)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  for (const w of landingWards)
    for (const k of ["vc", "collisions", "combined"] as const)
      expect(w[k].length).toBeGreaterThan(0);
});

it("matches the app's rankings in every ward and list", () => {
  const value = {
    vc: (r: { vc?: number }) => r.vc?.toFixed(12),
    collisions: (r: { collisions?: number }) => String(r.collisions),
    combined: (r: { score?: number; combinedScore?: number }) =>
      String(r.score ?? r.combinedScore),
  };
  const appRank = {
    vc: "vcRank",
    collisions: "collisionRank",
    combined: "combinedRank",
  } as const;
  for (const w of landingWards)
    for (const k of ["vc", "collisions", "combined"] as RankKind[]) {
      const app = results.wards[w.ward][k]
        .map((s) => `${s[appRank[k]]} ${value[k](s as never)}`)
        .sort();
      const sheet = w[k].map((r) => `${r.rank} ${value[k](r as never)}`).sort();
      expect([w.ward, k, sheet]).toEqual([w.ward, k, app]);
    }
});

it("shows a ward's list, switches lists and opens the app", async () => {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <Landing />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId("landing-list-title")).toHaveTextContent("Ward 1 · Combined");
  await act(async () => fireEvent.press(screen.getByLabelText("Ward 7")));
  await act(async () => fireEvent.press(screen.getByText("V/C ratio")));
  expect(screen.getByTestId("landing-list-title")).toHaveTextContent("Ward 7 · V/C ratio");
  expect(screen.getByText("1.06")).toBeTruthy();
  expect(screen.getByText("Berry Rd → Jenkins Ave")).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText("Open the Norman Flow app")));
  expect(mockReplace).toHaveBeenCalledWith("/");
});
