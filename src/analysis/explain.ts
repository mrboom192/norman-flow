// Plain-language explanations built only from the loaded data: why one segment
// ranks above another, and why a segment can be high on collisions but lower on
// V/C. Pure TypeScript. These describe the numbers; they never say why crashes
// happen or recommend projects (City rules).
import { rankSegments } from "./rankings";
import { normalizeRoad, roadNames } from "./roads";
import type { SegmentCrashRow } from "./crashStats";
import type { RankKind, Results, Segment, SegmentResult } from "./types";

export type Scope = number | "city";

const num = (n: number) => n.toLocaleString("en-US");
const vc2 = (v?: number) => (v === undefined ? "N/A" : v.toFixed(2));
const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(\d+)(St|Nd|Rd|Th)\b/g, (_, d, x) => d + x.toLowerCase())
    .replace(/\b(Ne|Nw|Se|Sw)\b/g, (m) => m.toUpperCase());

/** "Lindsey St, segment 3 (Berry Rd to Jenkins Ave)" */
export function segmentLabel(s: Segment, withEnds = true) {
  const ends =
    withEnds && s.from && s.to
      ? ` (${titleCase(s.from)} to ${titleCase(s.to)})`
      : "";
  return `${titleCase(s.road)}, segment ${s.index}${ends}`;
}

/** Ranked lists for one ward, or citywide. */
export function rankScope(
  results: Results,
  scope: Scope,
): Record<RankKind, SegmentResult[]> | undefined {
  return scope === "city"
    ? rankSegments(results.segments)
    : results.wards[scope];
}

/**
 * Segments named in a question, in the order they appear: a road name followed
 * by a segment number ("Lindsey St segment 3", "LINDSEY ST | 03", "Lindsey St #3").
 * Roads named without a number come back in `roadsOnly`.
 */
export function findSegmentMentions(question: string, segments: Segment[]) {
  const text = ` ${normalizeRoad(question).replace(/[?!,;:]/g, " ")} `;
  const roads = [...new Set(segments.map((s) => s.road))];
  type Hit = { at: number; end: number; road: string };
  const hits: Hit[] = [];
  for (const road of roads)
    for (const name of [...new Set(roadNames(road))].sort(
      (a, b) => b.length - a.length,
    )) {
      const pattern = new RegExp(
        `[ (]${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}(?=[ )|#])`,
        "g",
      );
      for (const m of text.matchAll(pattern))
        hits.push({ at: m.index!, end: m.index! + m[0].length, road });
    }
  // Keep the longest match where names overlap ("12TH AVE NE" over "12TH AVE").
  hits.sort((a, b) => a.at - b.at || b.end - a.end);
  const kept: Hit[] = [];
  for (const h of hits)
    if (!kept.some((k) => h.at < k.end && h.end > k.at)) kept.push(h);
  const found: Segment[] = [];
  const roadsOnly: string[] = [];
  for (const h of kept) {
    const after = text.slice(h.end);
    const n = after.match(
      /^\s*(?:[|#(,-]\s*)?(?:SEGMENT|SEG|SECTION|PART|NO|NUMBER)?\s*#?\s*0*(\d{1,2})\b/,
    );
    const segment =
      n && segments.find((s) => s.road === h.road && s.index === Number(n[1]));
    if (segment) {
      if (!found.includes(segment)) found.push(segment);
    } else if (!roadsOnly.includes(h.road)) roadsOnly.push(h.road);
  }
  return { segments: found, roadsOnly };
}

function row(lists: Record<RankKind, SegmentResult[]>, id: string) {
  return {
    combined: lists.combined.find((s) => s.id === id),
    vc: lists.vc.find((s) => s.id === id),
    collisions: lists.collisions.find((s) => s.id === id),
  };
}

/** Picks the ward to compare in: the one asked for, else one both segments share, else citywide. */
export function comparisonScope(a: Segment, b: Segment, ward?: number): Scope {
  if (ward) return ward;
  const shared = a.wards.filter((w) => b.wards.includes(w));
  return shared.length === 1 ? shared[0] : "city";
}

/** Why `a` ranks above (or below) `b` in a ward or citywide, from V/C rank, collision rank and score. */
export function compareSegments(
  results: Results,
  a: Segment,
  b: Segment,
  scope: Scope,
): string {
  const lists = rankScope(results, scope);
  const where = scope === "city" ? "citywide" : `in Ward ${scope}`;
  if (!lists) return `There are no rankings ${where} yet.`;
  const ra = row(lists, a.id),
    rb = row(lists, b.id);
  const missing = [
    [a, ra],
    [b, rb],
  ].filter(([, r]) => !(r as typeof ra).combined) as [Segment, typeof ra][];
  if (missing.length) {
    const notIn = missing.map(([s]) =>
      scope !== "city" && !s.wards.includes(scope)
        ? `${segmentLabel(s, false)} isn’t in Ward ${scope}`
        : `${segmentLabel(s, false)} isn’t in the combined list (it needs both a traffic count and at least one collision)`,
    );
    return `I can’t compare them ${where}: ${notIn.join("; ")}.`;
  }
  const A = ra.combined!,
    B = rb.combined!;
  const [first, second] =
    A.combinedRank! < B.combinedRank! ||
    (A.combinedRank === B.combinedRank && (A.vc ?? 0) >= (B.vc ?? 0))
      ? [A, B]
      : [B, A];
  const line = (s: SegmentResult) =>
    `${segmentLabel(s, false)}: V/C rank ${s.vcRank} (V/C ${vc2(s.vc)}) + collision rank ${s.collisionRank} (${num(s.collisions ?? 0)} collisions) = score ${s.combinedScore}, combined rank #${s.combinedRank}.`;
  const parts = [`Ranked ${where}:`, line(first), line(second)];
  if (first.combinedScore === second.combinedScore)
    parts.push(
      `Their scores are tied, so they share rank #${first.combinedRank}. In a tie the segment with the higher V/C is listed first.`,
    );
  else {
    const vcBetter = first.vcRank! < second.vcRank!;
    const collBetter = first.collisionRank! < second.collisionRank!;
    const gap = second.combinedScore! - first.combinedScore!;
    const why =
      vcBetter && collBetter
        ? "it ranks higher on both V/C and collisions"
        : vcBetter
          ? `its V/C rank is ${second.vcRank! - first.vcRank!} places better, which outweighs its collision rank being ${first.collisionRank! - second.collisionRank!} places worse`
          : collBetter
            ? `its collision rank is ${second.collisionRank! - first.collisionRank!} places better, which outweighs its V/C rank being ${first.vcRank! - second.vcRank!} places worse`
            : "its ranks add up to a lower score";
    parts.push(
      `${segmentLabel(first, false)} is ahead by ${gap} point${gap === 1 ? "" : "s"} because ${why}. A lower score ranks higher.`,
    );
  }
  return parts.join(" ");
}

/** Median segment length (miles) of the given segments. */
export function medianLength(segments: Segment[]) {
  const l = segments.map((s) => s.lengthMi).sort((a, b) => a - b);
  if (!l.length) return undefined;
  return l.length % 2
    ? l[(l.length - 1) / 2]
    : (l[l.length / 2 - 1] + l[l.length / 2]) / 2;
}

/**
 * The data behind a segment's collision rank vs its V/C rank: capacity from
 * its lanes, traffic volume, length, and where its crashes were placed.
 */
export function explainCollisionsVsVc(
  results: Results,
  segment: Segment,
  crashes: SegmentCrashRow | undefined,
  scope: Scope = "city",
): string {
  const lists = rankScope(results, scope);
  const r = lists && row(lists, segment.id);
  const s = r?.vc ?? r?.collisions;
  const where = scope === "city" ? "citywide" : `in Ward ${scope}`;
  if (!s || s.vcRank === undefined || s.collisionRank === undefined)
    return `${segmentLabel(segment)} isn’t ranked, so it has no V/C or collision rank to compare. ${segment.preparedStatus ? `Reason in the data: ${segment.preparedStatus}.` : ""}`.trim();
  const ranked = rankSegments(results.segments).vc;
  const median = medianLength(ranked);
  const higherCap = ranked.filter(
    (x) => (x.capacity ?? 0) > (s.capacity ?? 0),
  ).length;
  const parts = [
    `${segmentLabel(s)} is collision rank ${s.collisionRank} and V/C rank ${s.vcRank} ${where}.`,
    `V/C: its highest traffic count is ${num(s.maxVolume ?? 0)} vehicles a day. As a ${s.facility ?? "road"}${s.lanes && !/lane/i.test(s.facility ?? "") ? ` (${s.lanes} lanes)` : ""}, its LOS E capacity is ${num(s.capacity ?? 0)}, so V/C = ${num(s.maxVolume ?? 0)} ÷ ${num(s.capacity ?? 0)} = ${vc2(s.vc)}. ${higherCap === 0 ? "No ranked segment has a higher capacity." : `${higherCap} of the ${ranked.length} ranked segments have a higher capacity.`} A higher capacity lowers V/C for the same traffic.`,
    `Collisions are counted without regard to capacity: ${num(s.collisions ?? 0)} crashes from 2016 to 2026 are counted on this segment.`,
  ];
  if (crashes) {
    const credited = crashes.creditedFromCrossStreets;
    const loc = crashes.location;
    const placed = `${num(crashes.placed)} were placed on this road itself`;
    parts.push(
      credited !== undefined
        ? `Of those, ${placed}, and ${num(credited)} are intersection crashes counted here because an intersection crash counts for both roads.`
        : `${placed[0].toUpperCase()}${placed.slice(1)}.`,
    );
    if (loc)
      parts.push(
        `Of the ${num(crashes.placed)} placed on this road, ${num(loc.atIntersection)} were at an intersection and ${num(loc.alongRoad)} were along the road between intersections${loc.unknown ? ` (${num(loc.unknown)} couldn’t be classified)` : ""}.`,
      );
  }
  if (median !== undefined)
    parts.push(
      `Length: ${s.lengthMi.toFixed(2)} miles, compared with a typical ranked segment of ${median.toFixed(2)} miles${s.lengthMi > median * 1.15 ? ", so it covers more road than most" : s.lengthMi < median * 0.85 ? ", so it covers less road than most" : ""}.`,
    );
  parts.push(
    "These numbers describe the segment; they don’t say why crashes happen.",
  );
  return parts.join(" ");
}

/** Ranked segments whose collision rank is much better than their V/C rank (citywide). */
export function collisionHeavySegments(results: Results, limit = 5) {
  const vc = rankSegments(results.segments).vc;
  return vc
    .filter((s) => s.collisionRank !== undefined && s.vcRank !== undefined)
    .map((s) => ({ s, gap: s.vcRank! - s.collisionRank! }))
    .filter(({ s, gap }) => gap >= 15 && s.collisionRank! <= 30)
    .sort((a, b) => a.s.collisionRank! - b.s.collisionRank!)
    .slice(0, limit)
    .map(({ s }) => s);
}
