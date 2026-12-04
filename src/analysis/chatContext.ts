// The DATA the AI chatbot answers from: the loaded results, capacities, crash
// points and the "Data in this analysis" page text. Pure TypeScript.
import { cleaningContext } from "../config/cleaningHelp";
import { officialCapacities } from "./capacity";
import { roadLabel } from "./chatRoads";
import { computeStats } from "./dataStats";
import type { CrashStats } from "./crashStats";
import { cityLists } from "./rankings";
import type { Inputs, Results, SegmentResult } from "./types";
import { fillGlossary, glossary } from "../config/glossary";
import { glossaryNumbers } from "./glossaryNumbers";
import { dataYearsText } from "./dataYears";
import { aboutText } from "../config/aboutPages";
import { appGuideText } from "../config/appGuide";
import {
  excelToolAbout,
  excelToolNotice,
  excelToolSheets,
  excelToolSteps,
} from "../config/excelTool";
import { crashCleaning } from "../config/crashCleaning";
import { teamContext } from "../config/teamKnowledge";
import { dataPages } from "../config/dataPages";
import {
  defaultWatchLine,
  fillWatchLine,
  formatWatchLine,
  overCapacityLabel,
  watchLineLabel,
  watchLineRecommendation,
} from "../config/watchLine";

/** The City's rules for the app and chatbot, sent with every AI question. */
export const cityRules = [
  "Never recommend specific road projects, construction or engineering fixes, and never say which road to fund or prefer. The City decides; the app only ranks and explains.",
  "Road type changes, LOS C and Combined weighting are what-ifs that show how the numbers would move. Never suggest building, narrowing, widening or closing a road, and never say a change should be made.",
  "No cause analysis: never say or guess why crashes happen (speeding, road design, driver behavior, weather or anything else).",
  "No crash severity analysis: every crash counts the same.",
  "Lead with the ward lists: the City asked for ranked lists by ward. Call the all-wards list “across all wards” and give it only for reference, never as the main result.",
  `The City asked for ranked lists, not recommendations. Never call anything a recommendation. The only notes allowed are about the data (call them “notes on the data”): review the top of each ward’s list first; re-count traffic where it matters, including uncounted roads; ${watchLineRecommendation.replace("Track", "track")}; improve data quality at the source.`,
  "If the DATA can't answer a question, say so instead of guessing.",
  "You never see feedback sent to the City (the admin inbox): never show, guess or talk about what anyone reported. You can explain how to send feedback from the APP GUIDE.",
];

/** What the app is for, who uses it, the team's other tools and its limits. */
export const aboutAppContext = [
  "ABOUT NORMAN FLOW:",
  "- What it's for: it turns the City of Norman's traffic counts, police-recorded crashes and road segments into ranked lists of road segments for each of the 8 wards (V/C, collisions, combined). It ranks and explains; the City decides what to do.",
  "- Who uses it: City staff and council members (which segments rank highest in each ward), residents (explore their roads, send feedback), City admins (update the data, read the feedback Inbox, publish official data). Judges of the OU MIS Data Analytics Case Competition also use it.",
  "- The team's other tools: the Norman Flow Excel tool (macro-enabled workbook that reruns the rankings; admins: Menu → Update data → Excel tool), the Google Colab notebook (the Python steps that built the rankings and files; admins: Menu → Update data → Google Colab), a Power BI dashboard (charts and maps by ward; its year-by-year export powers Menu → Findings → Year by year; the dashboard itself isn't in the app), and Google My Maps (where the final 383-segment map was built; download Final_Segments.kmz from the Road segments data page or Sources).",
  "- The landing page normanflow.netlify.app/landing: a simple one-page view of the 24 ward lists (Wards 1–8 × V/C, collisions, combined) with Show top X, try-your-own-numbers and upload (nothing saved), print and Excel/CSV download. /qr shows a QR code for it.",
  "- Matching: a traffic count or crash counts for a segment only on the same street name and within 150 meters (about 490 feet) of its line; nearest segment wins. The crash heat map uses about 650 feet for display only.",
  "- Admin tools (City admins only): Update data (add new data & re-rank, saved versions, Restore official rankings (goes back to the latest finalized year, e.g. FY27, not always FY26), Excel tool, Colab), the Inbox (every admin sees every message, including admins added later; read, archive, star, a private note and delete are just for that admin: delete goes to their Deleted view for 30 days with Restore and a 5-second Undo, and the Inbox menu can delete messages before a date or empty Deleted; views Inbox, Starred, Archived, Deleted; Select for bulk actions; reply by email, and pass reports along with Email (opens the admin's own email app), Share (phone share sheet) or Copy as text, Download PDF and Export CSV; the sender's contact info is left out unless ticked; photo links expire in 7 days), a personal watch line (Settings → Admin; only their own view), and Finalize data on the Account page (publishes their data as the new official base for everyone after three confirmations; Official versions has an Official year selector listing every finalized year (FY26 original, FY27, FY28…): picking one makes it the official base for everyone with the same warnings plus typing REVERT (older year) or CONFIRM (newer year); regular users and guests never see it; nothing is deleted, and every switch is recorded with who and when). Every finalize or switch needs a short reason (e.g. “FY27 counts checked” or “Reverting a mistake”), shown in Official versions, and after any change no admin can finalize or switch again for 10 minutes (checked on the server; the app says who changed it, when, and how many minutes are left).",
  '- Fix file format (Menu → Update data for admins, and on /landing): rearranges a correct count or crash file whose layout is different (column order, header names, extra columns, sheet name, header on a later row, CSV) into the accepted layout without changing any value; it checks every value against the original ("Checked: X rows × Y columns, 0 values changed.") before Download fixed file (_formatted) or Use this file to re-rank. Check for possible typos only suggests fixes (street names not on the City\'s list, stray spaces, capitalization, impossible values, duplicates, blanks); approved fixes go into a separate _cleaned file with a change log. Runs on the device; nothing is uploaded.',
  "- What-if tools (personal, not the official rankings unless noted): Capacity level (Rankings or Menu → Data) switches between LOS E – road is full (official) and LOS C – traffic flows comfortably (smaller capacities, so higher V/C; the 3-lane City row has no LOS C value and keeps its LOS E capacity). Change road type (a road's page, its Rankings row menu or its map card) picks another ACOG road type (one-way streets take a lane count) with an optional reason and start/end dates; all 24 lists re-rank; Menu → Data → Road changes lists every change with Edit, Undo, Undo all and Before vs after, and says \"Construction ended – change back?\" after an end date (never automatic). Changed segments show a Changed tag, or a cone with Construction, and the original type; the map has a Road changes layer. City admins can make a change official for everyone (\"Official road change\", same warnings, reason and 10-minute wait as Finalize data). Combined weighting (slider above the Combined list on Rankings, Menu → Data, and next to the Combined list on /landing): Score = V/C weight × V/C rank + Collisions weight × collision rank, weights add to 100%, lowest first; official is 50/50; quick buttons Official 50 / 50, 70 / 30 V/C, 30 / 70 Collisions. The V/C and Collisions lists never change, and Finalize data always uses 50/50. All three are saved with saved versions and printed on exports.",
  "- Feedback: anyone can send the City feedback (Menu → Send feedback to the City, or Report something about this road on a road page) and edit it for 20 minutes (Menu → My reports). You never see the messages.",
  "- What it does NOT do: no project, fix or funding recommendations; no crash cause analysis; no crash severity; every crash is police-recorded and counts the same. Roads with no traffic count and collector roads aren't ranked.",
  "- If you don't know something, say so plainly and point to the Menu page that covers it (Menu search, Menu → How it works → Glossary, Menu → Data → Sources, Menu → Help → Chatbot tips). Never answer a different question instead.",
].join("\n");

/** How the AI answers questions about using the app. */
export const appRules = [
  "For questions about using the app (where something is, how to do something, whether a feature exists), answer from the APP GUIDE and name where it is (for example: Map → Data layers → Ward boundaries).",
  "Never say a feature doesn't exist. If the APP GUIDE doesn't mention it, say you're not sure and suggest the Menu search or the tours.",
];

/** How the AI names road segments, so the app can add buttons to each one. */
/** One segment's ranks: the same lines as the map card and road page. */
export const segmentRanksRule =
  'When you give one segment\'s ranks, write one line per ward it is in, using that ward\'s own lists: "Ward 4: V/C #1 · Collisions #4 · Combined #3" (write "not ranked" for a list it isn\'t on, e.g. "Combined not ranked"). Then, last, "Citywide (for reference): V/C #1 · Collisions #5 · Combined #2".';

export const namingRules = [
  "Never show a segment key such as CLASSEN BLVD | 03 as plain text. Every time you name a segment, write its key in double square brackets, exactly as in the DATA, e.g. [[CLASSEN BLVD | 03]]. The app replaces it with the road name and its From → To, and adds buttons.",
  'When you name two or more segments, put each one on its own line starting with "- ", followed by [[key]] and a colon, then its numbers (e.g. "- [[LINDSEY ST | 03]]: V/C 1.06").',
  "If ranks are tied, say so (ties share a rank).",
  segmentRanksRule,
];

export function buildChatContext({
  inputs,
  results,
  crashes,
  dataset,
  watchLine = defaultWatchLine,
  admin = false,
  countYears,
}: {
  /** The count years in the rankings (the bundled ones by default). */
  countYears?: number[];
  /** A City admin: the context includes the admin-only pages. */
  admin?: boolean;
  inputs: Inputs;
  results: Results | null;
  /** Crash counts by segment, ward and year (src/analysis/crashStats.ts). */
  crashes?: CrashStats;
  /** e.g. "Dataset: base data (official 2026 results)." plus any what-if note. */
  dataset: string;
  /** The watch line in use (the user's setting; default 0.80). */
  watchLine?: number;
}) {
  const lines: string[] = [
    "CITY RULES (always follow):",
    ...cityRules.map((r) => `- ${r}`),
    "",
    "HOW TO NAME ROADS (always follow):",
    ...namingRules.map((r) => `- ${r}`),
    "",
    "APP QUESTIONS (always follow):",
    ...appRules.map((r) => `- ${r}`),
    "",
    teamContext(),
    "",
    aboutAppContext,
    "",
    dataset,
    `DATA YEARS: ${dataYearsText(
      countYears,
      inputs.crashPoints?.map((p) => p.date),
    )}. Traffic counts are fiscal count years and aren't consecutive (there's no count every year), so always list them ("FY19, FY21, FY23, FY25, FY26"), never as a range like "FY19–FY26"; crash records are calendar dates covering every year ("2016–Aug 2026"). They're different data: always name them apart in that form.`,
    `WATCH LINE: set by the user: ${formatWatchLine(watchLine)}; default (the team's suggestion) ${watchLineLabel}. The Watch list is every ranked segment at or above it; over capacity stays fixed at ${overCapacityLabel}.`,
  ];
  const preset = results?.settings.capacityPreset;
  if (results) {
    const w = results.settings.combinedWeight ?? 50;
    const changed = results.segments.filter((s) => s.roadChange);
    lines.push(
      `WHAT-IFS IN USE: Combined weighting V/C ${w}% · Collisions ${100 - w}%${w === 50 ? " (official)" : " (custom, not the official rankings)"}; capacity level ${results.settings.capacityLevel === "c" ? "LOS C (what-if, not the official rankings)" : "LOS E (official)"}; road changes: ${changed.length ? changed.map((s) => `${s.road} #${String(s.index).padStart(2, "0")} was ${s.roadChange!.originalType} now ${s.facility}${s.roadChange!.official ? " (official)" : ""}${s.roadChange!.reason ? ` (${s.roadChange!.reason})` : ""}`).join("; ") : "none"}. Ranks and V/C in the DATA below already include these.`,
    );
  }
  lines.push(
    `Capacity table in use: ${preset ? `what-if preset "${preset.name}"` : "ACOG 2025 LOS E (default)"}.`,
  );
  if (results) {
    const ranked = results.segments.filter(
      (s) => s.rankable && s.maxVolume !== undefined,
    );
    lines.push(
      "",
      "RANKED SEGMENTS (key | road name as shown in the app | road | from → to | wards | miles | highest volume vpd | facility | lane source | LOS E capacity | V/C (2 decimals as shown in app) | collisions)",
      ...ranked.map((s) =>
        [
          s.id,
          roadLabel(s),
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
      "WARD RANKINGS. Each ward has three lists. Ties share a rank (1, 1, 3). Use these ranks exactly; never work them out yourself.",
    );
    const city = cityLists(results);
    const scopes: [
      string,
      Record<"vc" | "collisions" | "combined", SegmentResult[]> | undefined,
    ][] = [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map(
        (
          w,
        ): [
          string,
          Record<"vc" | "collisions" | "combined", SegmentResult[]> | undefined,
        ] => [`Ward ${w}`, results.wards[w]],
      ),
      ["All wards (for reference)", city],
    ];
    // The #1 on every list, ties included, so the model never has to search.
    const firsts = (
      list: SegmentResult[],
      rank: (s: SegmentResult) => number | undefined,
    ) => {
      const top = list[0] ? rank(list[0]) : undefined;
      return list.filter((s) => rank(s) === top);
    };
    lines.push("#1 ON EACH LIST (ties listed together):");
    for (const [name, lists] of scopes) {
      if (!lists) continue;
      const vc = firsts(lists.vc, (s) => s.vcRank).map(
        (s) => `${s.id} (V/C ${s.vc?.toFixed(2)})`,
      );
      const col = firsts(lists.collisions, (s) => s.collisionRank).map(
        (s) => `${s.id} (${s.collisions} collisions)`,
      );
      const comb = firsts(lists.combined, (s) => s.combinedRank).map(
        (s) => `${s.id} (score ${s.combinedScore})`,
      );
      lines.push(
        `- ${name}: V/C #1 ${vc.join(" and ") || "none"}; collisions #1 ${col.join(" and ") || "none"}; combined #1 ${comb.join(" and ") || "none"}`,
      );
    }
    for (const [name, lists] of scopes) {
      if (!lists) continue;
      lines.push(
        `${name} combined (${lists.combined.length} ranked; key, V/C rank + collision rank = score): ` +
          lists.combined
            .map(
              (s) =>
                `#${s.combinedRank} ${s.id} (${s.vcRank}+${s.collisionRank}=${s.combinedScore})`,
            )
            .join("; "),
        `${name} V/C list: ` +
          lists.vc
            .map((s) => `#${s.vcRank} ${s.id} (${s.vc?.toFixed(2)})`)
            .join("; "),
        `${name} collision list: ` +
          lists.collisions
            .map((s) => `#${s.collisionRank} ${s.id} (${s.collisions})`)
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
        ? `Police reports classified the ${loc.total} placed crashes using their From_At field: ${loc.atIntersection} at an intersection and ${loc.alongRoad} reported at a distance along the road.`
        : "The police-reported intersection split isn't available for the loaded crash file.",
      `Placed crashes by year: ${crashes.byYear.map((y) => `${y.year} ${y.placed}`).join(", ")}${crashes.latestDate ? ` (latest crash date ${crashes.latestDate}, so the last year is partial)` : ""}.`,
      `Placed crashes by ward (a border segment counts in each ward): ${crashes.byWard.map((w) => `Ward ${w.ward}: ${w.placed}`).join("; ")}.`,
    );
  }
  lines.push(
    "",
    "ADDING NEW DATA (Menu → Update data → Add new data & re-rank): choose a new year of traffic counts, a police crash export, or both, with any file name. The app matches them to each road segment and re-ranks all 8 wards after a preview. The Excel tool and Colab are other options, never required steps.",
    cleaningContext,
    "",
    "EXCEL TOOL (optional; Menu → Update data → Excel tool, file Norman_Flow_Macro_Enabled.xlsm)",
    excelToolAbout,
    ...excelToolSheets.map((x) => `- ${x.name}: ${x.about}`),
    "Steps: " + excelToolSteps.map((x, i) => `${i + 1}. ${x}`).join(" "),
    excelToolNotice.text,
  );
  lines.push("", appGuideText(watchLine, admin));
  lines.push(
    "",
    "GLOSSARY (Menu → How it works → Glossary)",
    ...glossary.map(
      (g) =>
        `- ${g.term}: ${fillGlossary(fillWatchLine(g.definition, watchLine), glossaryNumbers(results, { countYears, crashDates: inputs.crashPoints?.map((p) => p.date) }))}`,
    ),
  );
  lines.push("", "ABOUT THIS ANALYSIS PAGES", aboutText(admin));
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
