// Compare versions: Original, then each upload in order; viewing an earlier
// version swaps the whole app's results (with rank arrows against the
// version before), never gets saved, and the current data comes back.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import { runPipeline } from "../src/analysis/pipeline";
import {
  dataVersions,
  stopComparing,
  versionLabel,
  viewVersion,
} from "../src/services/compareVersions";
import { parseFile } from "../src/services/files";
import { combine, type DatasetFile, useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

let files: DatasetFile[];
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
  // An "upload" for 2027: the same rankings with one road's count raised.
  const csv = readFileSync(join(__dirname, "../assets/data/base", rankingsName), "utf8").replace(
    /^(CHAUTAUQUA AVE \| 02,[^\n]*?),6852\.0,([^,]*),([^,]*),34200,[^,]*,/m,
    "$1,6852.0,$2,$3,34200,0.2003508771929824,",
  );
  const upload = await parseFile({ name: "rankings 2027.csv", bytes: new TextEncoder().encode(csv) });
  files = [...base, { ...upload, source: "uploaded", importedAt: "2027-07-01" } as DatasetFile];
});

it("lists the Original, then each upload in order, named by year", () => {
  expect(versionLabel({ name: "ACOG FY27 counts.xlsx" })).toBe("Added 2027");
  expect(versionLabel({ name: "new crashes.csv" })).toBe("Added new crashes");
  expect(dataVersions(files).map((v) => v.label)).toEqual([
    "Original (City FY26 data)",
    "Added 2027",
  ]);
});

it("switches the whole app's results, keeps the real ones saved, and comes back", () => {
  const current = runPipeline(combine(files));
  useFlow.setState({ files, results: current, rankMovesFrom: null, compareStash: null, compareView: null } as never);
  viewVersion(0);
  const st = useFlow.getState();
  expect(st.compareView).toEqual({ index: 0, label: "Original (City FY26 data)" });
  expect(st.results).not.toBe(current);
  expect(st.compareStash?.results).toBe(current);
  // What gets saved is still the real data.
  const saved = (useFlow as unknown as { persist: { getOptions: () => { partialize: (s: unknown) => { results: unknown } } } })
    .persist.getOptions()
    .partialize(useFlow.getState());
  expect(saved.results).toBe(current);
  // The current version (the last one) puts the real results back.
  viewVersion(1);
  expect(useFlow.getState().results).toBe(current);
  expect(useFlow.getState().compareView).toBeNull();
  viewVersion(0);
  stopComparing();
  expect(useFlow.getState().results).toBe(current);
  expect(useFlow.getState().compareStash).toBeNull();
});
