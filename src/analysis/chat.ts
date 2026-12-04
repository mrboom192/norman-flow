import { guideMatches } from "../config/appGuide";
import { timeline } from "../config/aboutPages";
import { whatIfAnswer } from "./chatWhatIf";
import { aiUseFaq, faqsFor, logoFaq, teamFaq } from "../config/faq";
import { fillGlossary, glossary } from "../config/glossary";
import { glossaryNumbers } from "./glossaryNumbers";
import { countYearsText, crashRangeText } from "./dataYears";
import { explainMetric } from "./explainMetric";
import { segmentRankLines } from "./rankLines";
import {
  collisionHeavySegments,
  comparisonScope,
  compareSegments,
  explainCollisionsVsVc,
  findSegmentMentions,
  rankScope,
  segmentLabel,
} from "./explain";
import type { Inputs, Results, Segment, SegmentResult } from "./types";
import { gapCounts } from "./dataGaps";
import { displayRoad, normalizeRoad } from "./roads";
import {
  defaultWatchLine,
  fillWatchLine,
  formatWatchLine,
  watchLineNote,
  isOverCapacity,
  overCapacityLabel,
} from "../config/watchLine";

// "Which road is over capacity?", "over 1.0 V/C", "V/C above 1".
const overCapacityQuestion =
  /over[ -]capacity|\b(?:over|above|exceeds?|at least|greater than)\s+(?:a\s+)?(?:v\/c\s+(?:of\s+)?)?1(?:\.0+)?(?![\d.])/i;
// Asking for roads ("Which road…", "What are 3 streets…"), not what it means.
const listQuestion =
  /^(?!.*\b(?:mean|means|bad|why|how is|how do)\b).*\b(?:which|what|list|show|name|any|top|\d+\s+(?:streets?|roads?|segments?))\b/i;
// "approaching V/C 1.0", "close to capacity", "nearly over capacity".
const approachingQuestion =
  /\b(?:approach\w*|close to|closest to|near(?:ly|ing)?|almost|getting close)\b[^?]*\b(?:capacity|v\/c|1\.0)/i;

// "watch line", or the line's number written alone (0.80 → 0.8, 0.80, .8).
const watchLineQuestion = (line: number) => {
  const label = formatWatchLine(line);
  return new RegExp(
    `watch\\s*line|(?:^|[^\\d.])${label[0] === "0" ? "0?" : label[0]}\\.${label[2]}${label[3] === "0" ? "0?" : label[3]}(?!\\d)`,
    "i",
  );
};

/** Loaded data the rule-based answers can look things up in. */
export type ChatData = {
  inputs?: Inputs;
  /** The watch line in use (the user's setting; default 0.80). */
  watchLine?: number;
  /** A City admin: answers may point to admin-only pages. */
  admin?: boolean;
  /** The count years in the rankings (the bundled ones by default). */
  countYears?: number[];
};

const compareWords =
  /\b(above|below|ahead|behind|higher|lower|better|worse|before|after|beat|outrank|vs|versus|compare|compared|than|over|under)\b/i;
function isCollisionsVsVc(q: string) {
  return (
    /collision|crash/i.test(q) &&
    /\bv\/?c\b|capacity|traffic|volume/i.test(q) &&
    /\b(high|higher|more|top|many|lots|low|lower|less|but)\b/i.test(q)
  );
}

function segmentRankSummary(results: Results, s: Segment) {
  // Same lines as the map card and road page: one per ward (the ward's own
  // three lists), then citywide for reference.
  const lines = segmentRankLines(results, s);
  return [
    ...lines.wards.map((w) => {
      const r = results.wards[w.ward]?.combined.find((x) => x.id === s.id);
      return r
        ? `${w.text} (score ${r.vcRank} + ${r.collisionRank} = ${r.combinedScore}).`
        : `${w.text}.`;
    }),
    `${lines.citywide.text}.`,
  ];
}

/**
 * The loaded crash records' dates: "from January 1, 2016 to August 11, 2026"
 * and the last (partial) year, from the crash points themselves.
 */
export function crashDates(inputs: Inputs | undefined) {
  const dates = (inputs?.crashPoints ?? [])
    .map((p) => p.date)
    .filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d))
    .sort();
  if (!dates.length) return undefined;
  const long = (iso: string) =>
    new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  return {
    range: `from ${long(dates[0])} to ${long(dates[dates.length - 1])}`,
    lastYear: dates[dates.length - 1].slice(0, 4),
  };
}

/** Fills FAQ placeholders from the loaded data ({noCountSegments}, {crashDates}…). */
export function fillFaq(
  answer: string,
  results: Results | null,
  watchLine: number = defaultWatchLine,
  inputs?: Inputs,
  countYears?: number[],
) {
  const dates = crashDates(inputs);
  const gaps = results ? gapCounts(results.segments) : undefined;
  const count = (n: number | undefined, unknown: string) =>
    n === undefined
      ? unknown
      : `${n.toLocaleString("en-US")} segment${n === 1 ? "" : "s"}`;
  return fillWatchLine(answer, watchLine)
    .replace("{noCountSegments}", count(gaps?.["no-count"], "some segments"))
    .replace("{collectorSegments}", count(gaps?.collector, "some segments"))
    .replace("{crashDates}", dates?.range ?? "in the loaded data")
    .replace(/\{countYears\}/g, countYearsText(countYears))
    .replace(
      /\{crashYears\}/g,
      crashRangeText(inputs?.crashPoints?.map((p) => p.date)),
    )
    .replace("{lastCrashYear}", dates?.lastYear ?? "the last year");
}

export function answerQuestion(
  question: string,
  results: Results | null,
  data: ChatData = {},
  previousQuestion?: string,
): { text: string; source?: string } {
  const line = data.watchLine ?? defaultWatchLine;
  const lineLabel = formatWatchLine(line);
  // Who made the app comes before the logo: "who created you" is about the
  // team, never the pegasus.
  if (aiUseFaq.keywords.test(question)) return { text: aiUseFaq.answer };
  if (teamFaq.keywords.test(question)) return { text: teamFaq.answer };
  if (logoFaq.keywords.test(question)) {
    const wantsDetail =
      /\b(?:more|details?|elaborate|in[- ]depth|expand)\b/i.test(question);
    return { text: wantsDetail ? logoFaq.detailedAnswer : logoFaq.answer };
  }
  if (
    previousQuestion &&
    logoFaq.keywords.test(previousQuestion) &&
    /^(?:(?:can|could|would) you )?(?:tell me more|(?:explain|say) more|more details?|elaborate|expand on (?:it|that))(?: please)?[?!.]*$/i.test(
      question.trim(),
    )
  ) {
    return { text: logoFaq.detailedAnswer };
  }

  const inputs = data.inputs;
  const segments = inputs?.segments ?? results?.segments ?? [];
  const wardAsked = Number(question.match(/ward\s*([1-8])/i)?.[1]) || undefined;
  const mentions = segments.length
    ? findSegmentMentions(question, segments)
    : { segments: [], roadsOnly: [] };

  // Capacity level, road changes and the Combined weighting, from live data.
  const whatIf = whatIfAnswer(question, results);
  if (whatIf) return { text: whatIf };

  // Why does one segment rank above another?
  if (results && mentions.segments.length >= 2 && compareWords.test(question)) {
    const [a, b] = mentions.segments;
    return {
      text: compareSegments(results, a, b, comparisonScope(a, b, wardAsked)),
    };
  }

  // "Why does Robinson St rank above Main St?": two roads by name, each with
  // several segments. Compare them segment by segment.
  if (
    results &&
    compareWords.test(question) &&
    mentions.segments.length + mentions.roadsOnly.length >= 2 &&
    mentions.roadsOnly.length >= 1 &&
    /\b(?:rank|ranks|ranked|score|higher|lower|above|below|ahead|behind|better|worse|beat|outrank|compare|vs|versus)\b/i.test(
      question,
    )
  ) {
    const text = compareRoads(question, results, mentions, wardAsked);
    if (text) return { text };
  }

  // High on collisions but lower on V/C.
  if (results && isCollisionsVsVc(question)) {
    if (mentions.segments.length === 1) {
      return {
        text: explainCollisionsVsVc(
          results,
          mentions.segments[0],
          wardAsked ?? "city",
        ),
      };
    }
    const examples = collisionHeavySegments(results);
    if (examples.length)
      return {
        text: `Ranked segments that are much higher on collisions than on V/C (across all wards):\n${examples
          .map(
            (s) =>
              `- ${segmentLabel(s)}: collision rank ${s.collisionRank}, V/C rank ${s.vcRank}`,
          )
          .join(
            "\n",
          )}\nV/C depends on traffic and capacity (lanes); collisions are counted separately, so the two ranks can differ a lot. Ask about one by name, for example “Why is ${displayRoad(examples[0].road)} segment ${examples[0].index} high on collisions but lower on V/C?”, and I’ll show its lanes, capacity, traffic, length and crash total.`,
      };
  }

  // "Why is Lindsey St over capacity?", "What's the V/C on Classen Blvd?":
  // the road's own math (highest count ÷ capacity), not the general answer.
  if (
    results &&
    /over[ -]capacity|\bv\/?c\b|\bcapacity\b|congest/i.test(question) &&
    /\b(?:why|how|explain|what|which)\b/i.test(question) &&
    !compareWords.test(question.replace(/over[ -]capacity/gi, "")) &&
    (mentions.segments.length === 1 || mentions.roadsOnly.length === 1)
  ) {
    const named = mentions.segments[0];
    const ofRoad = named
      ? results.segments.filter((s) => s.id === named.id)
      : results.segments.filter(
          (s) => normalizeRoad(s.road) === normalizeRoad(mentions.roadsOnly[0]),
        );
    const withVc = ofRoad
      .filter((s) => s.vc != null)
      .sort((a, b) => b.vc! - a.vc!);
    if (ofRoad.length) {
      const pick = /over[ -]capacity/i.test(question)
        ? withVc.filter((s) => isOverCapacity(s.vc!))
        : withVc.slice(0, 1);
      const show = (pick.length ? pick : withVc.slice(0, 1)).slice(0, 3);
      if (!show.length)
        return {
          text: `${displayRoad(ofRoad[0].road)} has no usable traffic count on any segment, so it has no V/C ratio and isn’t ranked.`,
        };
      const parts = show.map((s) => {
        const e = explainMetric("vc", s, line);
        return `${segmentLabel(s)}: V/C = ${e.math}. ${e.lines.slice(0, 3).join(" ")}`;
      });
      const note =
        /over[ -]capacity/i.test(question) && !pick.length
          ? `No segment of ${displayRoad(ofRoad[0].road)} is over capacity (V/C ${overCapacityLabel} or higher). Its highest:\n`
          : "";
      return {
        text: `${note}${parts.join("\n")}\nV/C is the highest daily traffic count divided by the road’s LOS E capacity; ${overCapacityLabel} or more means more traffic than the road is designed to carry. It’s a measure of traffic load, not a judgment about the road.`,
      };
    }
  }

  // Explain one segment's rank.
  if (
    results &&
    mentions.segments.length === 1 &&
    /\b(rank|ranked|score|why|explain|placed|position)\b/i.test(question) &&
    !/how many/i.test(question)
  ) {
    const s = mentions.segments[0];
    return {
      text: `${segmentLabel(s)}. Score = V/C rank + collision rank; the lowest score is #1. ${segmentRankSummary(results, s).join(" ")}`,
    };
  }

  // Over capacity: V/C 1.0 or higher, citywide or in a named ward.
  if (
    results &&
    overCapacityQuestion.test(question) &&
    listQuestion.test(question)
  ) {
    const list = rankScope(results, wardAsked ?? "city")?.vc ?? [];
    const rows = list.filter((s) => isOverCapacity(s.vc ?? 0));
    const where = wardAsked ? `in Ward ${wardAsked}` : "across all wards";
    return {
      text: rows.length
        ? `${rows.length === 1 ? "One ranked segment is" : `${rows.length} ranked segments are`} over capacity (V/C ${overCapacityLabel} or higher) ${where}:\n${rows
            .map(
              (s) =>
                `- ${segmentLabel(s)}: V/C ${s.vc!.toFixed(2)}, V/C rank #${s.vcRank}`,
            )
            .join("\n")}`
        : `No ranked segment is over capacity (V/C ${overCapacityLabel} or higher) ${where}.${list[0] ? `\nThe highest V/C ${where}:\n- ${segmentLabel(list[0])}: V/C ${list[0].vc!.toFixed(2)}` : ""}`,
    };
  }

  // Approaching capacity: the highest V/C values still under 1.0.
  if (
    results &&
    approachingQuestion.test(question) &&
    listQuestion.test(question)
  ) {
    const asked = Number(
      question.match(/\b(\d{1,2})\s+(?:streets?|roads?|segments?)\b/i)?.[1],
    );
    const list = (rankScope(results, wardAsked ?? "city")?.vc ?? []).filter(
      (s) => s.vc !== undefined && !isOverCapacity(s.vc),
    );
    const band = list.filter((s) => s.vc! >= line);
    const rows = asked
      ? list.slice(0, asked)
      : band.length
        ? band
        : list.slice(0, 3);
    const where = wardAsked ? `in Ward ${wardAsked}` : "across all wards";
    const below = rows.filter((s) => s.vc! < line).length;
    return {
      text: rows.length
        ? `The ${rows.length === 1 ? "segment" : `${rows.length} segments`} closest to V/C ${overCapacityLabel} without reaching it (${where}):\n${rows
            .map(
              (s) =>
                `- ${segmentLabel(s)}: V/C ${s.vc!.toFixed(2)}, V/C rank #${s.vcRank}`,
            )
            .join("\n")}\n${
            below
              ? `${band.length} ${band.length === 1 ? "is" : "are"} at or above the ${lineLabel} watch line; the rest are below it.`
              : `All ${rows.length === 1 ? "of it is" : "are"} at or above the ${lineLabel} watch line.`
          }`
        : `No ranked segment ${where} has a V/C under ${overCapacityLabel}.`,
    };
  }

  // "What's on the watch list?": the roads at or above the watch line.
  if (
    results &&
    /watch\s*list/i.test(question) &&
    !/\b(?:where|how do|how can|find|open|get to|go to)\b/i.test(question)
  ) {
    const list = rankScope(results, wardAsked ?? "city")?.vc ?? [];
    const rows = list.filter((s) => (s.vc ?? 0) >= line);
    const where = wardAsked ? `in Ward ${wardAsked}` : "across all wards";
    return {
      text: rows.length
        ? `${rows.length === 1 ? "One segment is" : `${rows.length} segments are`} on the watch list (V/C ${lineLabel} or higher${watchLineNote(line)}) ${where}:\n${rows
            .map(
              (s) =>
                `- ${segmentLabel(s)}: V/C ${s.vc!.toFixed(2)}${isOverCapacity(s.vc!) ? ` (over capacity)` : ""}`,
            )
            .join(
              "\n",
            )}\nMenu → Findings → Watch list shows them, with the ones over capacity (V/C ${overCapacityLabel} or higher) first.`
        : `No ranked segment ${where} is at or above the watch line (V/C ${lineLabel}${watchLineNote(line)}).`,
    };
  }

  // Watch line (src/config/watchLine.ts) and above. Also answers its number
  // on its own ("0.8", "0.80", ".8"), not "2.8" or "0.85".
  if (results && watchLineQuestion(line).test(question)) {
    const rows = rankScope(results, "city")!
      .vc.filter((s) => (s.vc ?? 0) >= line)
      .map((s) => `- ${segmentLabel(s)}: V/C ${s.vc!.toFixed(2)}`);
    return {
      text: `The watch line is V/C ${lineLabel}${watchLineNote(line)}: segments at or above it are close to or over capacity and worth tracking every year. ${rows.length ? `At or above it now (across all wards):\n${rows.join("\n")}` : "No ranked segment is at or above it now."}`,
    };
  }

  const ward = question.match(/ward\s*([1-8])/i);
  const allWards =
    /\b(?:across )?all (?:8 |eight )?wards\b|\bcitywide\b|\bcity[- ]wide\b|\bin (?:the city|norman)\b/i.test(
      question,
    );
  const scope: "city" | number | undefined = ward
    ? Number(ward[1])
    : allWards
      ? "city"
      : undefined;
  const where = (sc: "city" | number) =>
    sc === "city" ? "across all wards" : `in Ward ${sc}`;
  // Which list: V/C, collisions or combined (the default).
  const kind: "vc" | "collisions" | "combined" =
    /\bv\/?c\b|capacity|traffic load|congest|busiest|most traffic/i.test(
      question,
    )
      ? "vc"
      : /collision|crash|accident/i.test(question)
        ? "collisions"
        : "combined";
  const listName = {
    vc: "V/C",
    collisions: "collision",
    combined: "combined",
  }[kind];
  const rankOf = (r: SegmentResult) =>
    kind === "vc"
      ? r.vcRank
      : kind === "collisions"
        ? r.collisionRank
        : r.combinedRank;
  const valueOf = (r: SegmentResult) =>
    kind === "vc"
      ? `V/C ${r.vc!.toFixed(2)}`
      : kind === "collisions"
        ? `${r.collisions?.toLocaleString("en-US")} crashes`
        : `score ${r.combinedScore} (V/C rank ${r.vcRank} + collision rank ${r.collisionRank})`;

  // Ties in a ward (or across all wards): which segments share a rank.
  if (results && scope !== undefined && /\bties?\b|\btied\b/i.test(question)) {
    const lists = rankScope(results, scope);
    const kinds = /v\/?c|collision|crash|combined|score/i.test(question)
      ? [kind]
      : (["combined", "vc", "collisions"] as const);
    const parts: string[] = [];
    for (const k of kinds) {
      const list = lists?.[k] ?? [];
      const rank = (r: SegmentResult) =>
        k === "vc"
          ? r.vcRank
          : k === "collisions"
            ? r.collisionRank
            : r.combinedRank;
      const groups = new Map<number, SegmentResult[]>();
      for (const r of list) {
        const n = rank(r);
        if (n !== undefined) groups.set(n, [...(groups.get(n) ?? []), r]);
      }
      const tied = [...groups].filter(([, rs]) => rs.length > 1).slice(0, 4);
      const name = { vc: "V/C", collisions: "collision", combined: "combined" }[
        k
      ];
      parts.push(
        tied.length
          ? `${name[0].toUpperCase()}${name.slice(1)} list:\n${tied
              .map(
                ([n, rs]) =>
                  `- #${n} (tie): ${rs.map((r) => segmentLabel(r)).join("; ")}`,
              )
              .join("\n")}`
          : `${name[0].toUpperCase()}${name.slice(1)} list: no ties.`,
      );
    }
    return {
      text: `Ties ${where(scope)} (ties share the best rank, so the next one skips: 1, 1, 3):\n${parts.join("\n")}`,
    };
  }

  // "#1", "number 1", "top", "first", "most", "highest": not any "1" (e.g.
  // "more than 100").
  if (
    scope !== undefined &&
    /\b(?:top|first|1st|highest|number one|most|biggest|worst)\b|#\s*1(?!\d)|\b(?:number|no\.?|rank(?:ed)?)\s*1(?!\d)/i.test(
      ward ? question.replace(ward[0], "") : question,
    )
  ) {
    // No list named ("What's #1 in Ward 2?"): #1 on each of the three lists.
    const kindNamed =
      /\bv\/?c\b|capacity|traffic|congest|busiest|collision|crash|accident|combined|score|overall/i.test(
        question,
      );
    if (results && !kindNamed) {
      const lists = rankScope(results, scope);
      const parts = (["combined", "vc", "collisions"] as const).map((k) => {
        const list = lists?.[k] ?? [];
        const rank = (r: SegmentResult) =>
          k === "vc"
            ? r.vcRank
            : k === "collisions"
              ? r.collisionRank
              : r.combinedRank;
        const value = (r: SegmentResult) =>
          k === "vc"
            ? `V/C ${r.vc!.toFixed(2)}`
            : k === "collisions"
              ? `${r.collisions?.toLocaleString("en-US")} crashes`
              : `score ${r.combinedScore} (V/C rank ${r.vcRank} + collision rank ${r.collisionRank})`;
        const first = list[0] ? rank(list[0]) : undefined;
        const top = list.filter((r) => rank(r) === first);
        const title = {
          combined: "Combined",
          vc: "V/C ratio",
          collisions: "Collisions",
        }[k];
        return !top.length
          ? `${title}: no ranked segments yet.`
          : `${title}${top.length > 1 ? ` (${top.length}-way tie at #${first})` : ""}:\n${top
              .map((r) => `- ${segmentLabel(r)}: ${value(r)}`)
              .join("\n")}`;
      });
      return {
        text: `#1 ${where(scope)} on each list:\n${parts.join("\n")}\nAsk about one list (V/C, collisions or combined) for more, or open Rankings.`,
      };
    }
    const list = (results && rankScope(results, scope)?.[kind]) ?? [];
    const first = list[0] ? rankOf(list[0]) : undefined;
    const top = list.filter((r) => rankOf(r) === first);
    const line = (r: SegmentResult) => `- ${segmentLabel(r)}: ${valueOf(r)}`;
    const name =
      scope === "city"
        ? "the list across all wards"
        : `Ward ${scope}’s ${listName} list`;
    const named =
      scope === "city" ? `the ${listName} list across all wards` : name;
    return {
      text: !top.length
        ? `There are no computed ${listName} rankings ${where(scope)} yet. Import the data to calculate them.`
        : top.length === 1
          ? `This segment is ranked #${first} in ${named}:\n${line(top[0])}`
          : `It’s a tie: ${top.length} segments share #${first} in ${named}, because their ${kind === "combined" ? "scores" : kind === "vc" ? "V/C ratios" : "crash counts"} are equal (ties share a rank, so the next one is #${first! + top.length}).${kind === "combined" ? " The one with the higher V/C is listed first." : ""}\n${top.map(line).join("\n")}`,
    };
  }
  // "How many crashes on Lindsey St?": each segment's count.
  if (
    results &&
    /collision|crash|accident/i.test(question) &&
    /\b(?:how many|number of|count|total)\b/i.test(question) &&
    !/segment\s*\d+/i.test(question) &&
    mentions.segments.length + mentions.roadsOnly.length === 1
  ) {
    const named = mentions.segments[0];
    const ofRoad = (
      named
        ? results.segments.filter((s) => s.id === named.id)
        : results.segments.filter(
            (s) =>
              normalizeRoad(s.road) === normalizeRoad(mentions.roadsOnly[0]),
          )
    ).sort((a, b) => a.index - b.index);
    if (ofRoad.length) {
      const years = crashRangeText(inputs?.crashPoints?.map((p) => p.date));
      const rows = ofRoad.map((s) =>
        typeof s.collisions === "number"
          ? `- ${segmentLabel(s)}: ${s.collisions.toLocaleString("en-US")} crash${s.collisions === 1 ? "" : "es"}`
          : `- ${segmentLabel(s)}: not counted (it isn’t ranked: ${s.maxVolume === undefined ? "no traffic count yet" : "not a ranked road"})`,
      );
      const road = displayRoad(ofRoad[0].road);
      return {
        text:
          ofRoad.length === 1
            ? `Police-recorded crashes counted on ${rows[0].slice(2)} (Crashes ${years}).`
            : `${road} has ${ofRoad.length} segments. Police-recorded crashes counted on each (Crashes ${years}):\n${rows.join("\n")}\nA crash where two segments meet can count for both, so these aren’t added together.`,
      };
    }
  }
  if (/collision|crash/i.test(question) && /segment\s*\d+/i.test(question)) {
    const index = Number(question.match(/segment\s*(\d+)/i)?.[1]);
    const normalized = normalizeRoad(question);
    // Prefer the segment parser (handles NE/SE pairs and SH-9); otherwise the
    // longest road name in the question, so "W Robinson St" beats "Robinson St".
    const mentioned = mentions.segments[0];
    const s =
      (mentioned && results?.segments.find((x) => x.id === mentioned.id)) ||
      results?.segments
        .filter(
          (s) =>
            s.index === index && normalized.includes(normalizeRoad(s.road)),
        )
        .sort((a, b) => b.road.length - a.road.length)[0];
    return {
      text:
        s?.collisions === null
          ? "The supplied data has no collision total for that segment."
          : s
            ? `${segmentLabel(s)} has ${s.collisions} matched collisions${s.maxVolume === undefined ? " and no matched traffic count; it is excluded from rankings" : ""}.`
            : "I couldn’t find that road segment in the loaded analysis. Try the full road name and segment number.",
    };
  }
  // "When did you build the Excel tool?": the matching Timeline step(s).
  // The Timeline is an admin-only page.
  if (data.admin && /\bwhen\b|\bwhat date\b|\bhow long\b/i.test(question)) {
    const topics: [RegExp, RegExp][] = [
      [/excel/i, /excel/i],
      [/colab|notebook/i, /colab|notebook/i],
      [/power ?bi|dashboard/i, /power bi/i],
      [/\blanes?\b/i, /lanes/i],
      [/segments?/i, /road segments/i],
      [/crash|collision/i, /crash/i],
      [/traffic counts?/i, /traffic counts/i],
      [/\bcity\b.*\b(?:answer|question|email)/i, /city answered/i],
      [/rankings?\b/i, /ran the rankings/i],
      [/\b(?:app|norman flow)\b/i, /norman flow app/i],
    ];
    const topic = topics.find(([asked]) => asked.test(question));
    const steps = topic ? timeline.filter((t) => topic[1].test(t.title)) : [];
    if (steps.length)
      return {
        text: `${steps.map((t) => `${t.date}: ${t.title}. ${t.body}`).join("\n")}\nMenu → About → Timeline has every step.`,
      };
  }
  const faq = faqsFor(Boolean(data.admin)).find((f) =>
    f.keywords.test(question),
  );
  if (faq)
    return {
      text: fillFaq(faq.answer, results, line, data.inputs, data.countYears),
      source: faq.source,
    };
  // "What is X?" for a Glossary term (Power BI, KMZ, LOS E…).
  if (
    /\b(?:what(?:['’]s| is| are| does)|define|definition|meaning|mean)\b/i.test(
      question,
    )
  ) {
    const q = question.toLowerCase();
    const term = glossary
      .map((g) => ({
        g,
        names: g.term
          .toLowerCase()
          .split(/\s*[/(),]\s*/)
          .map((x) => x.trim())
          .filter((x) => x.length >= 3),
      }))
      .filter(({ names }) =>
        names.some((name) =>
          new RegExp(
            `(?:^|[^a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z0-9])`,
          ).test(q),
        ),
      )
      .sort(
        (a, b) =>
          Math.max(...b.names.map((x) => (q.includes(x) ? x.length : 0))) -
          Math.max(...a.names.map((x) => (q.includes(x) ? x.length : 0))),
      )[0]?.g;
    if (term)
      return {
        text: `${term.term}: ${fillGlossary(fillWatchLine(term.definition, line), glossaryNumbers(results, { countYears: data.countYears, crashDates: inputs?.crashPoints?.map((p) => p.date) }))} Menu → How it works → Glossary has every term.`,
      };
  }
  // "How do I…" / "Where is…": the app guide says where it is.
  const guide = guideMatches(question, Boolean(data.admin))[0];
  if (guide)
    return { text: `${guide.where}. ${fillWatchLine(guide.text, line)}` };
  if (results && mentions.roadsOnly.length && compareWords.test(question))
    return {
      text: `Which segments do you mean? Each road is split into numbered segments of about a mile. Name them with a number, for example “${mentions.roadsOnly[0]} segment 2”. The Rankings tab shows every segment number.`,
    };
  if (/score|combined|rank/i.test(question))
    return {
      text: "Each ward is ranked separately, and ties share the best rank (1, 1, 3), as in our Excel tool. The combined score adds the V/C rank and collision rank: the lowest score comes first, and higher V/C breaks a score tie. Only segments with a V/C and at least one matched collision enter the combined list.",
    };
  return {
    text: "I don’t know that one, so I won’t guess. The Menu search finds any page in the app; Menu → How it works → Glossary explains the terms; Menu → Help → Chatbot tips lists the questions I can answer. You can also ask “What’s #1 in Ward 3?”, why one segment ranks above another, or for collisions on a named road segment.",
  };
}

/**
 * "Why does Robinson St rank above Main St?": each road's ranked segments in
 * one ward (asked, or the only one they share) or across all wards, and which
 * road's best segment ranks higher and why (V/C rank + collision rank).
 */
function compareRoads(
  question: string,
  results: Results,
  mentions: { segments: Segment[]; roadsOnly: string[] },
  wardAsked: number | undefined,
): string | undefined {
  // Each named road (or named segment), in the order the question names them.
  const at = (name: string) =>
    normalizeRoad(question).indexOf(normalizeRoad(name));
  const groups = [
    ...mentions.segments.map((s) => ({
      name: segmentLabel(s),
      at: at(s.road),
      segs: results.segments.filter((x) => x.id === s.id),
    })),
    ...mentions.roadsOnly.map((road) => ({
      name: displayRoad(road),
      at: at(road),
      segs: results.segments.filter(
        (x) => normalizeRoad(x.road) === normalizeRoad(road),
      ),
    })),
  ]
    .sort((a, b) => a.at - b.at)
    .slice(0, 2);
  if (groups.length < 2 || groups.some((g) => !g.segs.length)) return undefined;
  const wardsOf = (segs: Segment[]) => new Set(segs.flatMap((s) => s.wards));
  const [wa, wb] = groups.map((g) => wardsOf(g.segs));
  const shared = [...wa].filter((w) => wb.has(w)).sort((a, b) => a - b);
  const scope: "city" | number =
    wardAsked ?? (shared.length === 1 ? shared[0] : "city");
  const lists = rankScope(results, scope);
  if (!lists) return undefined;
  const where = scope === "city" ? "across all wards" : `in Ward ${scope}`;
  const ranked = groups.map((g) => {
    const ids = new Set(g.segs.map((s) => s.id));
    const rows = lists.combined
      .filter((r) => ids.has(r.id))
      .sort((a, b) => a.combinedRank! - b.combinedRank!);
    return { ...g, rows, unranked: g.segs.length - rows.length };
  });
  const rowText = (r: SegmentResult) =>
    `- ${segmentLabel(r)}: #${r.combinedRank}, score ${r.combinedScore} (V/C rank ${r.vcRank} + collision rank ${r.collisionRank}; V/C ${r.vc!.toFixed(2)}, ${r.collisions?.toLocaleString("en-US")} crashes)`;
  const block = (g: (typeof ranked)[number]) => {
    const shown = g.rows.slice(0, 5);
    const extra = g.rows.length - shown.length;
    return `${g.name}: ${g.rows.length} of ${g.segs.length} segment${g.segs.length === 1 ? "" : "s"} ranked ${where}${g.unranked ? ` (the other ${g.unranked === 1 ? "one isn’t" : `${g.unranked} aren’t`} in the combined list)` : ""}\n${shown.map(rowText).join("\n")}${extra > 0 ? `\n(${extra} more ranked segment${extra === 1 ? "" : "s"} not shown)` : ""}`;
  };
  const [a, b] = ranked;
  const bestA = a.rows[0],
    bestB = b.rows[0];
  let verdict: string;
  if (!bestA || !bestB) {
    const none = !bestA ? a : b;
    verdict = `${none.name} has no segment in the combined list ${where}, so the other ranks higher.`;
  } else {
    const [hi, lo, hiRow, loRow] =
      bestA.combinedScore! <= bestB.combinedScore!
        ? [a, b, bestA, bestB]
        : [b, a, bestB, bestA];
    const reasons = [
      hiRow.vcRank! < loRow.vcRank!
        ? `a better V/C rank (${hiRow.vcRank} vs ${loRow.vcRank})`
        : hiRow.vcRank! > loRow.vcRank!
          ? `a worse V/C rank (${hiRow.vcRank} vs ${loRow.vcRank})`
          : `the same V/C rank (${hiRow.vcRank})`,
      hiRow.collisionRank! < loRow.collisionRank!
        ? `a better collision rank (${hiRow.collisionRank} vs ${loRow.collisionRank})`
        : hiRow.collisionRank! > loRow.collisionRank!
          ? `a worse collision rank (${hiRow.collisionRank} vs ${loRow.collisionRank})`
          : `the same collision rank (${hiRow.collisionRank})`,
    ];
    const tie = hiRow.combinedScore === loRow.combinedScore;
    verdict = tie
      ? `Their best segments tie on score ${hiRow.combinedScore}; ${segmentLabel(hiRow)} is listed first because its V/C is higher.`
      : `${hi === a ? "" : "Actually, "}${hi.name}’s best segment, ${segmentLabel(hiRow)} (#${hiRow.combinedRank}, score ${hiRow.combinedScore}), ranks above ${lo.name}’s best, ${segmentLabel(loRow)} (#${loRow.combinedRank}, score ${loRow.combinedScore}): it has ${reasons.join(" and ")}. A lower score ranks higher.`;
  }
  return `Comparing ${where}. Score = V/C rank + collision rank; the lowest score is #1.\n${block(a)}\n${block(b)}\n${verdict}${scope === "city" && shared.length > 1 ? ` They share Wards ${shared.join(", ")}; ask about one ward to compare there.` : ""}`;
}
