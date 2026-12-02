// The City's files for uploads on /landing, read on the first upload only
// (the page itself needs none of them), from the same bundled assets and
// with the same parser as the app.
import { Asset } from "expo-asset";
import { baseAssets } from "./base-assets.generated";
import { parseFile } from "./files";
import type { DatasetFile } from "../store/useFlow";

let loading: Promise<DatasetFile[]> | null = null;

export function loadLandingBase(): Promise<DatasetFile[]> {
  loading ??= Promise.all(
    baseAssets.map(async (asset) => {
      const response = await fetch(Asset.fromModule(asset.module).uri);
      if (!response.ok) throw new Error(`Couldn’t read the City’s data (${asset.name}).`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const parsed = await parseFile({ name: asset.name, bytes });
      return { ...parsed, source: "base" as const, baseVersion: asset.version };
    }),
  ).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}
