// The DATA the AI chatbot answers from: the loaded results, capacities, crash
// points and the "Data in this analysis" page text. Pure TypeScript.
import { officialCapacities } from "./capacity";
import { computeStats } from "./dataStats";
import type { CrashStats } from "./crashStats";
import type { Inputs, Results } from "./types";
import { aboutText } from "../config/aboutPages";
import { crashCleaning } from "../config/crashCleaning";
import { dataPages } from "../config/dataPages";

/** The City's rules for the app and chatbot, sent with every AI question. */
export const cityRules = [
  "Never recommend specific road projects, construction or engineering fixes, and never say which road to fund or prefer. The City decides; the app only ranks and explains.",
  "No cause analysis: never say or guess why crashes happen (speeding, road design, driver behavior, weather or anything else).",
  "No crash severity analysis: every crash counts the same.",
  "The only recommendations allowed: review the top-ranked segments first; re-count traffic where it matters, including uncounted roads; track a yearly watch line at V/C 0.90; improve data quality at the source.",
  "If the DATA can't answer a question, say so instead of guessing.",
];

export function buildChatContext({
  inputs,
  results,
  crashes,
  dataset,
}: {
  inputs: Inputs;
  results: Results | null;
  /** Crash counts by segment, ward and year (src/analysis/crashStats.ts). */
  crashes?: CrashStats;
  /** e.g. "Dataset: base data (official 2026 results)." plus any what-if note. */
  dataset: string;
}) {
  const lines: string[] = [
    "CITY RULES (always follow):",
    ...cityRules.map((r) => `- ${r}`),
    "",
    dataset,
  ];
  const preset = results?.settings.capacityPreset;
  lines.push(
    `Capacity table in use: ${preset ? `what-if preset "${preset.name}"` : "ACOG 2025 LOS E (official)"}.`,
  );
  if (results) {
    const ranked = results.segments.filter(
      (s) => s.rankable && s.maxVolume !== undefined,
    );
    lines.push(
      "",
      "RANKED SEGMENTS (key | road | from → to | wards | miles | highest volume vpd | facility | lane source | LOS E capacity | V/C (2 decimals as shown in app) | collisions)",
      ...ranked.map((s) =>
        [
          s.id,
          s.road,
          `${s.from ?? ""} → ${s.to ?? ""}`,
          s.wards.map((w) => `Ward ${w}`).join(", "),
          s.lengthMi,
          s.maxVolume,
          s.facility ?? "",
          s.laneSource ?? "",
          s.capacity,
          s.vc?.toFixed(2),
          s.collisions ?? "unknown",
        ].join(" | "),
      ),
      "",
      "WARD RANKINGS (combined rank: key, V/C rank + collision rank = score). Ties share a rank.",
    );
    for (let w = 1; w <= 8; w++) {
      const list = results.wards[w]?.combined ?? [];
      lines.push(
        `Ward ${w} (${list.length} ranked): ` +
          list
            .map(
              (s) =>
                `#${s.combinedRank} ${s.id} (${s.vcRank}+${s.collisionRank}=${s.combinedScore})`,
            )
            .join("; "),
      );
    }
    const unranked = results.segments.filter((s) => !s.publishedRanked);
    lines.push(
      "",
      `UNRANKED SEGMENTS: ${unranked.length} (shown gray on the map). Reasons: ` +
        Object.entries(
          unranked.reduce<Record<string, number>>((n, s) => {
            const k = s.preparedStatus ?? "Not ranked";
            n[k] = (n[k] ?? 0) + 1;
            return n;
          }, {}),
        )
          .map(([k, n]) => `${k}: ${n}`)
          .join("; "),
    );
  }
  lines.push(
    "",
    "LOS E CAPACITIES (vehicles/day)",
    ...Object.entries(officialCapacities).map(
      ([k, v]) =>
        `${k}: ${(preset?.values[k] ?? v.e).toLocaleString("en-US")}${v.note ? ` (${v.note})` : ""}`,
    ),
  );
  if (crashes) {
    const loc = crashes.location;
    lines.push(
      "",
      `CRASH DATA (no causes, no severity). Cleaning in the team's notebook: ${crashCleaning.rawRecords.toLocaleString("en-US")} raw police records (${crashCleaning.dateRange}) → ${crashCleaning.duplicates} duplicates removed → ${crashCleaning.privateProperty.toLocaleString("en-US")} parking-lot (private property) crashes and ${crashCleaning.noUsableLocation} with no usable location removed → ${crashes.usable.toLocaleString("en-US")} with a usable location → ${crashes.notOnStudySegment.toLocaleString("en-US")} not on any study segment → ${crashes.placed.toLocaleString("en-US")} placed on a study segment (${crashes.placedOnRanked.toLocaleString("en-US")} on ranked segments, ${crashes.placedOnUnranked.toLocaleString("en-US")} on unranked ones). Each crash point is placed once; in the rankings an intersection crash counts for both roads, so a segment's counted collisions can exceed the crashes placed on it.`,
      loc
        ? `Location of placed crashes: ${loc.atIntersection} at an intersection, ${loc.alongRoad} along the road, ${loc.unknown} unknown. Rule: at an intersection = crash point within ${crashes.locationThresholdMeters} m of the cross street named in the police report (measured on the City street centerline map).`
        : "Location split (intersection vs along the road) isn't available for the loaded crash file.",
      `Placed crashes by year: ${crashes.byYear.map((y) => `${y.year} ${y.placed}`).join(", ")}${crashes.latestDate ? ` (latest crash date ${crashes.latestDate}, so the last year is partial)` : ""}.`,
      `By ward (segments touching the ward; a border segment counts in each ward): ${crashes.byWard
        .map(
          (w) =>
            `Ward ${w.ward}: ${w.placed} placed, ${w.countedOnRanked} counted on ranked segments${w.location ? `, ${w.location.atIntersection} at intersections, ${w.location.alongRoad} along the road` : ""}`,
        )
        .join("; ")}.`,
      "BY SEGMENT (key | counted in rankings | placed on this road | credited from cross streets | at intersection | along road | unknown)",
      ...crashes.bySegment
        .filter((r) => r.ranked)
        .map((r) =>
          [
            r.segment.id,
            r.counted ?? "",
            r.placed,
            r.creditedFromCrossStreets ?? "",
            r.location?.atIntersection ?? "",
            r.location?.alongRoad ?? "",
            r.location?.unknown ?? "",
          ].join(" | "),
        ),
    );
  }
  lines.push("", "ABOUT THIS ANALYSIS PAGES", aboutText());
  const stats = computeStats(inputs, results);
  lines.push("", "DATA IN THIS ANALYSIS PAGES");
  for (const page of dataPages)
    lines.push(
      `## ${page.title}`,
      `What it is: ${page.whatItIs}`,
      `Where it came from: ${page.whereFrom}`,
      `How we used it: ${page.howUsed.join(" ")}`,
      `Key numbers: ${page.keyNumbers
        .map((k) => `${k.label} ${stats[k.stat] ?? "N/A"}`)
        .join("; ")}`,
    );
  return lines.join("\n");
}
