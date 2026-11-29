// Saved versions: save, load, rename, delete, download file round trip, and
// Restore original rankings never deletes them.
import { beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runPipeline } from "../src/analysis/pipeline";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import {
  readVersionFile,
  versionFileName,
  versionToFile,
} from "../src/services/savedVersions";
import { combine, type DatasetFile, useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const bytes = (name: string) =>
  new Uint8Array(readFileSync(join(__dirname, "../assets/data/base", name)));
let base: DatasetFile[];
let official: Results;
beforeAll(async () => {
  base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: bytes(name) })),
      source: "base" as const,
    })),
  );
  official = runPipeline(combine(base));
});
beforeEach(() => {
  useFlow.setState({
    files: base,
    results: official,
    previous: null,
    settings: official.settings,
    savedVersions: [],
    activeVersionId: null,
  });
});

it("saves, renames, loads and deletes a version without touching the rankings", () => {
  const s = useFlow.getState();
  const v = s.saveVersion("  FY27   draft ");
  expect(v.name).toBe("FY27 draft");
  expect(useFlow.getState().activeVersionId).toBe(v.id);
  expect(useFlow.getState().savedVersions).toHaveLength(1);

  useFlow.getState().renameVersion(v.id, "FY27 final");
  expect(useFlow.getState().savedVersions[0].name).toBe("FY27 final");

  // Loading reruns the same analysis: the same ranks come back.
  useFlow.getState().restoreOfficial();
  expect(useFlow.getState().activeVersionId).toBeNull();
  useFlow.getState().loadVersion(v.id);
  expect(useFlow.getState().activeVersionId).toBe(v.id);
  expect(
    useFlow
      .getState()
      .results!.wards[1].combined.map((r) => [r.id, r.combinedRank]),
  ).toEqual(official.wards[1].combined.map((r) => [r.id, r.combinedRank]));

  useFlow.getState().deleteVersion(v.id);
  expect(useFlow.getState().savedVersions).toHaveLength(0);
  expect(useFlow.getState().activeVersionId).toBeNull();
  expect(useFlow.getState().results).not.toBeNull();
});

it("never deletes saved versions on Restore original rankings or Reset map", () => {
  useFlow.getState().saveVersion("Keep me");
  useFlow.getState().restoreOfficial();
  useFlow.getState().resetMap();
  expect(useFlow.getState().savedVersions.map((v) => v.name)).toEqual([
    "Keep me",
  ]);
});

it("round-trips a downloaded .json file and ignores other files", () => {
  const v = useFlow.getState().saveVersion("FY27 draft");
  const file = { name: versionFileName(v.name), bytes: versionToFile(v) };
  expect(file.name).toBe("Norman-Flow-FY27-draft.json");
  const back = readVersionFile(file)!;
  expect(back).toMatchObject({
    id: v.id,
    name: "FY27 draft",
    savedAt: v.savedAt,
  });
  expect(back.settings).toEqual(v.settings);

  expect(
    readVersionFile({
      name: "norman_segments.geojson",
      bytes: bytes(segmentLayer),
    }),
  ).toBeUndefined();
  expect(() =>
    readVersionFile({
      name: "broken.json",
      bytes: new TextEncoder().encode('{"kind":"norman-flow-saved-version",'),
    }),
  ).toThrow(/damaged/);

  // Opening a file adds it to the list (once) and loads it.
  useFlow.setState({ savedVersions: [] });
  useFlow.getState().openVersion(back);
  useFlow.getState().openVersion(back);
  expect(useFlow.getState().savedVersions).toHaveLength(1);
  expect(useFlow.getState().activeVersionId).toBe(v.id);
});

it("clears the loaded version when new data is imported", () => {
  useFlow.getState().saveVersion("Before import");
  useFlow.getState().commit(base);
  expect(useFlow.getState().activeVersionId).toBeNull();
  expect(useFlow.getState().savedVersions).toHaveLength(1);
});
