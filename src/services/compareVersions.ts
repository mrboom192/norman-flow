// Compare versions (Menu → Update data → Compare versions, City admins):
// the whole app switches between the Original (City FY26 data) and each
// upload in order ("Added 2027", "Added 2028"). Viewing an earlier version
// swaps the loaded results for that version's, with rank arrows against the
// version before it; the real results wait in `compareStash` (and are what
// gets saved), and come back when the current version is picked again.
import { runPipeline } from "../analysis/pipeline";
import { rankSnapshot } from "../analysis/rankMoves";
import type { Results } from "../analysis/types";
import { combine, type DatasetFile, isFoundation, useFlow } from "../store/useFlow";

export type DataVersion = { index: number; label: string; files: DatasetFile[] };

/** "Added 2027" from a file name with a year, else "Added <file name>". */
export function versionLabel(file: Pick<DatasetFile, "name">) {
  const full = file.name.match(/\b(?:FY)?(20\d\d)\b/i)?.[1];
  const fy = file.name.match(/\bFY ?(\d\d)\b/i)?.[1];
  const year = full ?? (fy ? `20${fy}` : undefined);
  return `Added ${year ?? file.name.replace(/\.[^.]+$/, "")}`;
}

/** Original, then one version per upload, in the order they were added. */
export function dataVersions(files: DatasetFile[]): DataVersion[] {
  // The official data is part of the "Original" everyone sees.
  const base = files.filter(isFoundation);
  const uploads = files.filter((f) => !isFoundation(f));
  return [
    { index: 0, label: "Original (City FY26 data)", files: base },
    ...uploads.map((file, i) => ({
      index: i + 1,
      label: versionLabel(file),
      files: [...base, ...uploads.slice(0, i + 1)],
    })),
  ];
}

// Each version's results, worked out once per set of files.
const cache = new Map<string, Results>();
const keyOf = (files: DatasetFile[]) =>
  files.map((f) => `${f.source}:${f.name}:${f.importedAt ?? ""}`).join("|");

export function versionResults(version: DataVersion, settings = useFlow.getState().settings) {
  const key = keyOf(version.files);
  let results = cache.get(key);
  if (!results) {
    results = runPipeline(combine(version.files), settings, "");
    cache.set(key, results);
  }
  return results;
}

/** Shows a version everywhere in the app (the last one is the current data). */
export function viewVersion(index: number) {
  const st = useFlow.getState();
  const versions = dataVersions(st.files);
  const version = versions[index];
  if (!version) return;
  const stash = st.compareStash ?? {
    results: st.results,
    rankMovesFrom: st.rankMovesFrom,
    hideRankMoves: st.hideRankMoves,
  };
  if (index === versions.length - 1) {
    // The current data: put the real results back.
    st.set({ ...stash, compareStash: null, compareView: null });
    return;
  }
  const results = versionResults(version);
  const before = index > 0 ? versionResults(versions[index - 1]) : null;
  st.set({
    compareStash: stash,
    compareView: { index, label: version.label },
    results,
    // Rank arrows: against the version before this one.
    rankMovesFrom: before ? rankSnapshot(before) : null,
    hideRankMoves: false,
  });
}

/** Back to the current data (turning Compare off, or new data arriving). */
export function stopComparing() {
  const st = useFlow.getState();
  if (st.compareStash) st.set({ ...st.compareStash, compareStash: null, compareView: null });
  else if (st.compareView) st.set({ compareView: null });
}

// New or removed files while comparing: the real results are the new ones,
// so the comparison ends (the stash is dropped, not put back).
useFlow.subscribe((state, prev) => {
  if (state.files !== prev.files && (state.compareStash || state.compareView)) {
    cache.clear();
    useFlow.setState({ compareStash: null, compareView: null });
  }
});
