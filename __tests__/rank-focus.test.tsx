// "See its rank" from the map: the target row opens expanded and outlined.
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { runPipeline } from "../src/analysis/pipeline";
import { emptyInputs, type SegmentResult } from "../src/analysis/types";
import { rankSegments } from "../src/analysis/rankings";
import Rankings from "../src/app/(tabs)/ranks";
import { SegmentRow } from "../src/components/SegmentRow";
import { useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock("../src/services/download", () => ({ download: jest.fn() }));
jest.mock("../src/components/Sheet", () => ({
  Sheet: ({
    visible,
    children,
  }: {
    visible: boolean;
    children: React.ReactNode;
  }) => (visible ? children : null),
}));
// lucide ships ESM only; icons don't matter here.
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

const segment: SegmentResult = {
  id: "MAIN ST | 03",
  road: "MAIN ST",
  index: 3,
  of: 8,
  lengthMi: 1,
  roadTotalMi: 8,
  wards: [3],
  wardMajority: 3,
  start: [35.2, -97.4],
  end: [35.21, -97.4],
  geometry: [
    [35.2, -97.4],
    [35.21, -97.4],
  ],
  lanes: 4,
  laneCoverage: 100,
  travelDirection: "two-way",
  rankable: true,
  source: "test",
  maxVolume: 30000,
  capacity: 34200,
  vc: 0.88,
  collisions: 722,
  vcRank: 2,
  collisionRank: 1,
  combinedScore: 3,
  combinedRank: 1,
  flags: [],
};

it("a highlighted row starts expanded and outlined; a normal row starts collapsed", async () => {
  await render(<SegmentRow segment={segment} highlighted />);
  expect(screen.getByText("Show on map")).toBeTruthy();
  const outlined = StyleSheet.flatten(
    screen.getByLabelText("Selected segment").props.style,
  );
  expect(outlined.borderLeftWidth).toBe(2);

  await screen.rerender(<SegmentRow key="plain" segment={segment} />);
  expect(screen.queryByText("Show on map")).toBeNull();
  expect(screen.queryByLabelText("Selected segment")).toBeNull();
});

it("sorts ranking metrics in both directions for a ward and citywide", async () => {
  const results = runPipeline(emptyInputs());
  results.segments = [
    { ...segment, id: "A", road: "First Road" },
    { ...segment, id: "B", road: "Second Road", vc: 0.5, collisions: 30 },
    {
      ...segment,
      id: "C",
      road: "Third Road",
      wards: [4],
      vc: 0.2,
      collisions: 2,
    },
  ];
  results.wards[3] = rankSegments(
    results.segments.filter((s) => s.wards.includes(3)),
  );
  useFlow.setState({ results, ward: 3 });
  await render(<Rankings />);

  const firstRank = () =>
    screen.getAllByRole("button", { name: /^Rank \d+:/ })[0].props
      .accessibilityLabel;
  const tool = (name: RegExp) =>
    fireEvent.press(screen.getByRole("button", { name }));
  const option = (name: RegExp) =>
    fireEvent.press(screen.getByRole("button", { name }));
  const sortBy = async (field: RegExp, order?: RegExp) => {
    await tool(/^Sort:/);
    await option(field);
    if (order) await option(order);
    await option(/^Done$/);
  };
  const ranking = async (label: RegExp) => {
    await tool(/^Ranking:/);
    await option(label);
  };
  const wardPick = async (label: RegExp) => {
    await tool(/^Ward:/);
    await option(label);
  };
  // The page opens on Collisions; Combined score sorting needs Combined.
  await ranking(/^Combined/);
  await sortBy(/^Combined score/);
  expect(firstRank()).toMatch(/^Rank 1: First Road/);
  await sortBy(/^Combined score/, /^Highest to lowest/);
  expect(firstRank()).toMatch(/^Rank 2: Second Road/);
  await wardPick(/^All wards \(for reference\)$/);
  expect(firstRank()).toMatch(/^Rank 3: Third Road/);

  for (const metric of ["V/C ratio", "Collisions"]) {
    await ranking(new RegExp(`^${metric.replace("/", "\\/")}`));
    await sortBy(new RegExp(`^${metric.replace("/", "\\/")}$`));
    expect(firstRank()).toMatch(/^Rank 1: First Road/);
    await sortBy(
      new RegExp(`^${metric.replace("/", "\\/")}$`),
      /^Lowest to highest/,
    );
    expect(firstRank()).toMatch(/^Rank 3: Third Road/);
    await wardPick(/^Ward 3$/);
    expect(firstRank()).toMatch(/^Rank 2: Second Road/);
    await sortBy(
      new RegExp(`^${metric.replace("/", "\\/")}$`),
      /^Highest to lowest/,
    );
    expect(firstRank()).toMatch(/^Rank 1: First Road/);
    await wardPick(/^All wards \(for reference\)$/);
  }
});

it("the toolbar shows a summary, marks changes with a dot, and resets them", async () => {
  const results = runPipeline(emptyInputs());
  results.segments = [
    { ...segment, id: "A", road: "First Road", wards: [1] },
    { ...segment, id: "B", road: "Second Road", wards: [1], vc: 1.06 },
  ];
  results.wards[1] = rankSegments(results.segments);
  useFlow.setState({
    results,
    ward: 1,
    rankKind: "collisions",
    rankCitywide: false,
  });
  await render(<Rankings />);
  const press = (name: RegExp) =>
    fireEvent.press(screen.getByRole("button", { name }));

  // Opens on Ward 1 · Collisions, nothing changed.
  expect(screen.getByText("Ward 1 · Collisions · 2 ranked")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Ranking: Collisions" }),
  ).toBeTruthy();
  expect(screen.queryByText("Filters & sort")).toBeNull();

  // Ranking sheet: one-line explanations; choosing closes it and adds a dot.
  await press(/^Ranking:/);
  expect(screen.getByText("V/C rank + collision rank")).toBeTruthy();
  await press(/^V\/C ratio/);
  expect(screen.queryByText("V/C rank + collision rank")).toBeNull();
  expect(screen.getByText("Ward 1 · V/C ratio · 2 ranked")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Ranking: V/C ratio" }),
  ).toBeTruthy();
  // V/C #1 is the 1.06 segment.
  expect(
    screen.getAllByRole("button", { name: /^Rank \d+:/ })[0].props
      .accessibilityLabel,
  ).toMatch(/^Rank 1: Second Road/);

  // Ward sheet: Wards 1–8, then all wards last (for reference).
  await press(/^Ward:/);
  const labels = [
    ...Array.from({ length: 8 }, (_, i) => `Ward ${i + 1}`),
    "All wards (for reference)",
  ];
  for (const label of labels)
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
  const order = screen
    .getAllByRole("button")
    .map((b) => b.props.accessibilityLabel)
    .filter((l: string) => labels.includes(l));
  expect(order).toEqual(labels);
  await press(/^All wards \(for reference\)$/);
  expect(screen.getByText("All wards · V/C ratio · 2 ranked")).toBeTruthy();
  await press(/^Ward: All wards$/);
  await press(/^Reset$/);
  expect(screen.getByText("Ward 1 · V/C ratio · 2 ranked")).toBeTruthy();

  // Search opens across the toolbar and closes with X, clearing it.
  await press(/^Search roads$/);
  await fireEvent.changeText(screen.getByLabelText("Search roads"), "first");
  expect(
    screen.getByText("Ward 1 · V/C ratio · 1 ranked · “first”"),
  ).toBeTruthy();
  await press(/^Close search$/);
  expect(screen.getByText("Ward 1 · V/C ratio · 2 ranked")).toBeTruthy();

  // Download sheet has the PDF and the Excel exports.
  await press(/^Download rankings$/);
  expect(screen.getByRole("button", { name: "Download as PDF" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Export all 8 wards" }),
  ).toBeTruthy();
});
