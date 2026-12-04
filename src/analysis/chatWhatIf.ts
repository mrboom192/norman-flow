// Live chatbot answers for the capacity tools and the Combined weighting:
// "Which roads have changes?", "What would Lindsey's V/C be at LOS C?",
// "What happens to Lindsey St at 70% collisions?". Pure TypeScript. These
// only describe what the numbers do; they never recommend construction or
// projects.
import capacity from "../config/capacity.json";
import { roadLabel } from "./chatRoads";
import { findSegmentMentions } from "./explain";
import { cleanWeight, officialWeight, rankSegments, scoreText, weightLabel } from "./rankings";
import { changeText, levelOf, oneWayKey, segmentTypeKey, typeCapacity } from "./roadChanges";
import type { CapacityTable, Results, Segment, SegmentResult } from "./types";

const table = capacity as CapacityTable;
const num = (n: number) => n.toLocaleString("en-US");
const ratio = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

/** The segments a question names: a whole road ("Lindsey"), or one segment. */
function asked(question: string, results: Results): SegmentResult[] {
  // "Lindsey's" → "Lindsey"; "Lindsey" alone also matches Lindsey St.
  const q = question.replace(/(\w)['’]s\b/g, "$1");
  const found = findSegmentMentions(q, results.segments as Segment[]);
  const ids = new Set(found.segments.map((s) => s.id));
  const roads = new Set(found.roadsOnly.map((r) => (typeof r === "string" ? r : (r as Segment).road)));
  let out = results.segments.filter((s) => ids.has(s.id) || roads.has(s.road));
  if (!out.length) {
    // A bare first word of a road name ("Lindsey"), at least 4 letters.
    const words = q.toUpperCase().match(/[A-Z0-9]{4,}/g) ?? [];
    const skip = /^(WHAT|WOULD|WHICH|ROAD|ROADS|WITH|COLLISIONS?|CRASH(?:ES)?|HAPPENS?|WEIGHT(?:ING)?|RANK(?:S|ED)?|CAPACITY)$/;
    out = results.segments.filter((s) =>
      words.some((w) => !skip.test(w) && s.road.split(/\s+/).includes(w)),
    );
  }
  return out;
}

/** "18,075 ÷ 10,000 = 1.81 at LOS C (1.06 at LOS E)" for each counted segment. */
function losCLine(results: Results, s: SegmentResult) {
  if (!s.maxVolume || !s.capacity) return undefined;
  const level = levelOf(results.settings);
  const change = s.roadChange;
  let e: number | undefined;
  let c: number | undefined;
  let fellBack = false;
  if (change) {
    const lanes = change.type === oneWayKey ? change.lanes : undefined;
    e = typeCapacity(change.type, "e", lanes).capacity;
    const at = typeCapacity(change.type, "c", lanes);
    c = at.capacity;
    fellBack = at.fellBack;
  } else {
    const key = segmentTypeKey(s);
    const row = key ? table[key] : undefined;
    if (level === "e") {
      e = s.capacity;
      if (row?.c !== undefined) c = Math.round((row.c * s.capacity) / row.e);
      else {
        c = s.capacity;
        fellBack = true;
      }
    } else {
      c = s.capacity;
      e = row && row.c !== undefined && !s.noLosC ? Math.round((row.e * s.capacity) / row.c) : s.capacity;
      fellBack = Boolean(s.noLosC);
    }
  }
  if (!c || !e) return undefined;
  return `${roadLabel(s)}: ${num(s.maxVolume)} ÷ ${num(c)} = ${ratio(s.maxVolume / c)} at LOS C (${num(s.maxVolume)} ÷ ${num(e)} = ${ratio(s.maxVolume / e)} at LOS E)${fellBack ? ". This road type has no LOS C value, so its LOS E capacity is used" : ""}.`;
}

/** The weight a question asks for, as the V/C share (0–100). */
export function askedWeight(question: string): number | undefined {
  const coll = /(\d{1,3})\s*%\s*(?:on |for )?(?:collisions?|crash(?:es)?)|(?:collisions?|crash(?:es)?)\s*(?:weight(?:ed)?\s*)?(?:at|of|=|to)?\s*(\d{1,3})\s*%/i.exec(question);
  if (coll) return cleanWeight(100 - Number(coll[1] ?? coll[2]));
  const vc = /(\d{1,3})\s*%\s*(?:on |for )?v\/?c|v\/?c\s*(?:weight(?:ed)?\s*)?(?:at|of|=|to)?\s*(\d{1,3})\s*%/i.exec(question);
  if (vc) return cleanWeight(Number(vc[1] ?? vc[2]));
  const split = /\b(\d{1,3})\s*\/\s*(\d{1,3})\b/.exec(question);
  if (split && Number(split[1]) + Number(split[2]) === 100 && /weight/i.test(question))
    return cleanWeight(Number(split[1]));
  return undefined;
}

export function whatIfAnswer(question: string, results: Results | null): string | undefined {
  if (!results) return undefined;

  // Which roads have changes?
  if (
    /\b(?:which|what|list|any|show)\b.*\b(?:roads?|segments?|streets?)\b.*\b(?:changes?|changed|construction)\b|\broad changes\b.*\?|\bwhich\b.*\bchanged\b/i.test(question) &&
    !/\bhow\b/i.test(question)
  ) {
    const changed = results.segments.filter((s) => s.roadChange);
    if (!changed.length)
      return "No road types are changed right now. Use Change road type on a road’s page, its Rankings row or its map card to try one.";
    return [
      `${changed.length} segment${changed.length === 1 ? " has" : "s have"} a road type change:`,
      ...changed.map(
        (s) =>
          `- ${roadLabel(s)}: ${changeText(s)} → now ${s.facility}, capacity ${num(s.roadChange!.originalCapacity ?? 0)} → ${num(s.capacity ?? 0)}${s.roadChange!.reason ? ` (${s.roadChange!.reason})` : ""}`,
      ),
      "Menu → Data → Road changes lists them with Edit and Undo.",
    ].join("\n");
  }

  // V/C at LOS C for a named road.
  if (/\blos\s*c\b/i.test(question)) {
    const segs = asked(question, results).filter((s) => s.maxVolume && s.capacity);
    if (segs.length) {
      const lines = segs.map((s) => losCLine(results, s)).filter(Boolean) as string[];
      if (lines.length)
        return [
          ...lines.map((l) => (lines.length > 1 ? `- ${l}` : l)),
          "LOS C is a personal what-if (Capacity level on Rankings or Menu → Data), not the official rankings.",
        ].join("\n");
    }
  }

  // A road's Combined rank at another weighting.
  const w = askedWeight(question);
  if (w !== undefined && /\b(?:collisions?|crash(?:es)?|v\/?c|weight)/i.test(question)) {
    const segs = asked(question, results).filter((s) => s.vc !== undefined);
    if (segs.length) {
      const lines: string[] = [];
      const wards = Object.keys(results.wards).map(Number).sort((a, b) => a - b);
      for (const ward of wards) {
        const inWard = results.segments.filter((s) => s.wards.includes(ward));
        const at = rankSegments(inWard, w).combined;
        const base = rankSegments(inWard, officialWeight).combined;
        for (const s of segs) {
          if (!s.wards.includes(ward)) continue;
          const now = at.find((r) => r.id === s.id);
          const was = base.find((r) => r.id === s.id);
          if (!now || !was) continue;
          const move = was.combinedRank! - now.combinedRank!;
          lines.push(
            `- Ward ${ward}: ${roadLabel(s)} is Combined #${now.combinedRank} (score ${scoreText(now.combinedScore, w)}), ${move === 0 ? "the same as" : move > 0 ? `up ${move} from` : `down ${-move} from`} #${was.combinedRank} at the official 50/50.`,
          );
        }
      }
      if (lines.length)
        return [
          `At ${weightLabel(w)}:`,
          ...lines,
          "Custom weighting is a personal what-if (the slider above the Combined list), not the official rankings. The V/C and Collisions lists don’t change.",
        ].join("\n");
      return `${roadLabel(segs[0])} isn’t on a Combined list (it needs both a traffic count and a placed crash), so the weighting doesn’t change it.`;
    }
  }
  return undefined;
}
