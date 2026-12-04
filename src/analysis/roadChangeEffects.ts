// The effect of road changes: the rankings without any change ("before"),
// and each ward's rank change for a segment. Pure TypeScript.
import { defaultSettings, runPipeline } from "./pipeline";
import { cityLists } from "./rankings";
import type { Inputs, Results } from "./types";

const rank = (v: number | undefined) => (v === undefined ? "not ranked" : `#${v}`);

/** The rankings with no road changes at all (personal or official). */
export function withoutChanges(inputs: Inputs, settings: Results["settings"], only?: string) {
  if (only) {
    const roadChanges = { ...settings.roadChanges };
    const officialRoadChanges = { ...settings.officialRoadChanges };
    delete roadChanges[only];
    delete officialRoadChanges[only];
    return runPipeline(inputs, { ...defaultSettings, ...settings, roadChanges, officialRoadChanges });
  }
  return runPipeline(inputs, { ...defaultSettings, ...settings, roadChanges: {}, officialRoadChanges: {} });
}

/** A segment's V/C, collision and combined rank in a scope. */
export function ranksIn(r: Results, ward: number | "all", id: string) {
  const lists = ward === "all" ? cityLists(r) : r.wards[ward];
  return {
    vc: lists?.vc.find((x) => x.id === id)?.vcRank,
    collisions: lists?.collisions.find((x) => x.id === id)?.collisionRank,
    combined: lists?.combined.find((x) => x.id === id)?.combinedRank,
  };
}

/** "Ward 4: V/C #12 → #3 · Combined #8 → #5", each ward then citywide. */
export function wardRankChanges(before: Results, after: Results, id: string) {
  const s = after.segments.find((x) => x.id === id);
  if (!s) return [];
  const line = (ward: number | "all") => {
    const a = ranksIn(before, ward, id),
      b = ranksIn(after, ward, id);
    return `${ward === "all" ? "Citywide" : `Ward ${ward}`}: V/C ${rank(a.vc)} → ${rank(b.vc)} · Combined ${rank(a.combined)} → ${rank(b.combined)}`;
  };
  return [...s.wards.map(line), line("all")];
}
