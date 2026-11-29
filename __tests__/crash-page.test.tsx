import { beforeAll, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import policeReports from "../assets/data/derived/crash-report-summary.json";
import { rankScope } from "../src/analysis/explain";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import CrashData from "../src/app/about/crashes";
import { parseFile } from "../src/services/files";
import { combine, useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));
jest.mock("expo-router", () => ({ router: {} }));
jest.mock("../src/components/Sheet", () => ({
  Sheet: ({
    visible,
    children,
  }: {
    visible: boolean;
    children: React.ReactNode;
  }) => (visible ? children : null),
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_target, key) => (key === "__esModule" ? false : () => null) },
    ),
);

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
      baseVersion:
        name === crashLayer ? policeReports.crashPointsSha256 : undefined,
    })),
  );
  results = runPipeline(combine(files));
  useFlow.setState({ files, results });
});

it("separates the police overview, charts and factor reference into tabs", async () => {
  await render(<CrashData />);
  expect(screen.getAllByText("7,108")).toHaveLength(2);
  expect(screen.getAllByText("10,873")).toHaveLength(2);
  expect(
    screen.getByLabelText("At an intersection: 7,108, Along the road: 10,873"),
  ).toBeTruthy();
  expect(screen.getByText("Total")).toBeTruthy();
  expect(screen.queryByText("Unknown")).toBeNull();

  await fireEvent.press(screen.getByRole("tab", { name: "By ward" }));
  expect(screen.getAllByLabelText(/^Ward [1-8]: [\d,]+$/)).toHaveLength(8);
  expect(screen.queryByText("From police records to the map")).toBeNull();

  await fireEvent.press(screen.getByRole("tab", { name: "By year" }));
  expect(
    screen.getAllByLabelText(/^20(?:1[6-9]|2[0-6]): [\d,]+$/),
  ).toHaveLength(11);

  await fireEvent.press(
    screen.getByRole("tab", { name: "Police-reported factors" }),
  );
  expect(screen.getByText("What police reports recorded")).toBeTruthy();
  expect(screen.getByLabelText("Inattention Other: 2,877")).toBeTruthy();
  expect(screen.queryByText("Crashes by year")).toBeNull();
});

it("filters and sorts CSV crash counts without renumbering ranks", async () => {
  await render(<CrashData />);
  await fireEvent.press(screen.getByRole("tab", { name: "By segment" }));
  const renderedRows = () =>
    screen.getAllByRole("button", { name: /^#\d+.+ crashes$/ });
  expect(renderedRows()).toHaveLength(10);
  expect(screen.queryByText("Placed here")).toBeNull();
  await fireEvent.press(renderedRows()[0]);
  expect(screen.getByText(/Combined rank #/)).toBeTruthy();

  await fireEvent.press(screen.getByText("Show: Top 10"));
  await fireEvent.press(screen.getByText("Top 25"));
  expect(renderedRows()).toHaveLength(25);
  await fireEvent.press(screen.getByText("Show: Top 25"));
  await fireEvent.press(screen.getByText("All"));
  expect(renderedRows()).toHaveLength(
    rankScope(results, "city")!.collisions.length,
  );
  expect(
    renderedRows().some((row) =>
      row.props.accessibilityLabel.includes("(tie)"),
    ),
  ).toBe(true);

  await fireEvent.press(screen.getByText("Ward: All"));
  await fireEvent.press(screen.getByRole("button", { name: "Ward 4" }));
  await fireEvent.press(screen.getByText("Sort: Most crashes first"));
  await fireEvent.press(screen.getByText("Fewest first"));
  const fewest = results.wards[4].collisions.at(-1)!;
  expect(renderedRows()[0].props.accessibilityLabel).toMatch(
    new RegExp(
      `^#${fewest.collisionRank}\\b.*\\b${fewest.collisions} crashes$`,
    ),
  );

  expect(renderedRows()).toHaveLength(rankScope(results, 4)!.collisions.length);
  await fireEvent.changeText(
    screen.getByLabelText("Find a road segment"),
    "nonexistent road",
  );
  expect(screen.getByText("No ranked segments match.")).toBeTruthy();
});
