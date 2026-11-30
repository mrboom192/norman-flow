// Ward summary: on Collisions the #1 road is the most-crashes road, shown once.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { WardSummaryCard } from "../src/components/WardSummary";
import { parseFile } from "../src/services/files";
import { combine, useFlow } from "../src/store/useFlow";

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

beforeAll(async () => {
  const dir = join(__dirname, "../assets/data/base");
  const files = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({
        name,
        bytes: new Uint8Array(readFileSync(join(dir, name))),
      })),
      source: "base" as const,
    })),
  );
  useFlow.setState({ results: runPipeline(combine(files)) });
});

it("shows #1 on Collisions with its crashes once, and no Most crashes row", async () => {
  await render(
    <WardSummaryCard scope="all" kind="collisions" onShowList={() => {}} />,
  );
  expect(screen.getByText("#1 on Collisions")).toBeTruthy();
  expect(screen.getByText(/ · [\d,]+ crashes$/)).toBeTruthy();
  expect(screen.queryByText("Most crashes")).toBeNull();
});

it("keeps both rows for V/C and Combined", async () => {
  for (const kind of ["vc", "combined"] as const) {
    await render(
      <WardSummaryCard scope={7} kind={kind} onShowList={() => {}} />,
    );
    expect(screen.getByText("Most crashes")).toBeTruthy();
  }
});
