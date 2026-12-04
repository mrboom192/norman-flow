// The bundled FY26 files, parsed the way startup parses them, for tests.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../../src/analysis/prepared";
import { parseFile } from "../../src/services/files";
import type { DatasetFile } from "../../src/store/useFlow";

const root = join(__dirname, "..", "..");
export async function bundledFiles(): Promise<DatasetFile[]> {
  return Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: new Uint8Array(readFileSync(join(root, "assets/data/base", name))) })),
      source: "base" as const,
    })),
  );
}
