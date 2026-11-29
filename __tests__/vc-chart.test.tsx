// Rankings V/C chart: values from the results file, 1.0 line, over capacity.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rankScope } from "../src/analysis/explain";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import { tiedRanks } from "../src/analysis/rankings";
import type { Results } from "../src/analysis/types";
import { VcChart } from "../src/components/VcChart";
import { parseFile } from "../src/services/files";
import { combine } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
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
    })),
  );
  results = runPipeline(combine(files));
});
const bars = () => screen.getAllByRole("button", { name: /Show details$/ });

it("shows the top 10 citywide V/C values, highest first, then all on request", async () => {
  const city = rankScope(results, "city")!;
  const onSelect = jest.fn();
  await render(
    <VcChart rows={city.vc} ties={tiedRanks(city).vc} onSelect={onSelect} />,
  );
  expect(screen.getByText("1.0 = at capacity")).toBeTruthy();
  expect(bars()).toHaveLength(10);
  const top = city.vc[0];
  expect(top.vc!).toBeGreaterThanOrEqual(1);
  expect(bars()[0].props.accessibilityLabel).toContain(
    `V/C ${top.vc!.toFixed(2)}, over capacity`,
  );
  // Only segments at or over 1.0 are labeled over capacity.
  expect(screen.getAllByText("⚠ Over capacity")).toHaveLength(
    city.vc.slice(0, 10).filter((s) => s.vc! >= 1).length,
  );
  await fireEvent.press(bars()[2]);
  expect(onSelect).toHaveBeenCalledWith(city.vc[2].id);

  await fireEvent.press(screen.getByText(`Show all ${city.vc.length}`));
  expect(bars()).toHaveLength(city.vc.length);
});

it("follows the selected ward's list", async () => {
  const ward1 = results.wards[1].vc;
  await render(<VcChart rows={ward1} ties={new Set()} onSelect={() => {}} />);
  expect(bars()).toHaveLength(Math.min(10, ward1.length));
  expect(screen.getAllByText(ward1[0].vc!.toFixed(2)).length).toBeGreaterThan(
    0,
  );
});
