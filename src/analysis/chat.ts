import { faqs, logoFaq } from "../config/faq";
import {
  collisionHeavySegments,
  comparisonScope,
  compareSegments,
  explainCollisionsVsVc,
  findSegmentMentions,
  rankScope,
  segmentLabel,
} from "./explain";
import type { Inputs, Results, Segment } from "./types";
import { displayRoad, normalizeRoad } from "./roads";
import { watchLevels, watchLineLabel } from "../config/watchLine";

// "watch line", or the line's number written alone (0.80 → 0.8, 0.80, .8).
const watchLineQuestion = new RegExp(
  `watch\\s*line|(?:^|[^\\d.])0?\\.${watchLineLabel[2]}${watchLineLabel[3] === "0" ? "0?" : watchLineLabel[3]}(?!\\d)`,
  "i",
);

/** Loaded data the rule-based answers can look things up in. */
export type ChatData = { inputs?: Inputs };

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
  const lines = s.wards.map((w) => {
    const r = results.wards[w]?.combined.find((x) => x.id === s.id);
    return r
      ? `Ward ${w}: V/C rank ${r.vcRank} + collision rank ${r.collisionRank} = score ${r.combinedScore}, so it is #${r.combinedRank} of ${results.wards[w].combined.length}.`
      : `Ward ${w}: not in the combined list.`;
  });
  const city = rankScope(results, "city")?.combined.find((x) => x.id === s.id);
  if (city)
    lines.push(
      `Citywide: V/C rank ${city.vcRank} + collision rank ${city.collisionRank} = score ${city.combinedScore}, #${city.combinedRank}.`,
    );
  return lines;
}

export function answerQuestion(
  question: string,
  results: Results | null,
  data: ChatData = {},
  previousQuestion?: string,
): { text: string; source?: string } {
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

  // Why does one segment rank above another?
  if (results && mentions.segments.length >= 2 && compareWords.test(question)) {
    const [a, b] = mentions.segments;
    return {
      text: compareSegments(results, a, b, comparisonScope(a, b, wardAsked)),
    };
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
        text: `Ranked segments that are much higher on collisions than on V/C (citywide): ${examples
          .map(
            (s) =>
              `${segmentLabel(s, false)} (collision rank ${s.collisionRank}, V/C rank ${s.vcRank})`,
          )
          .join(
            "; ",
          )}. V/C depends on traffic and capacity (lanes); collisions are counted separately, so the two ranks can differ a lot. Ask about one by name, for example “Why is ${segmentLabel(examples[0], false).replace(", segment", " segment")} high on collisions but lower on V/C?”, and I’ll show its lanes, capacity, traffic, length and crash total.`,
      };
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

  // Watch line (src/config/watchLine.ts) and above. Also answers its number
  // on its own ("0.8", "0.80", ".8"), not "2.8" or "0.85".
  if (results && watchLineQuestion.test(question)) {
    const rows = rankScope(results, "city")!
      .vc.filter((s) => (s.vc ?? 0) >= watchLevels.watchLine)
      .map((s) => `${segmentLabel(s)}: V/C ${s.vc!.toFixed(2)}`);
    return {
      text: `The watch line is V/C ${watchLineLabel}: segments at or above it are close to or over capacity and worth tracking every year. ${rows.length ? `At or above it now: ${rows.join("; ")}.` : "No ranked segment is at or above it now."}`,
    };
  }

  const ward = question.match(/ward\s*([1-8])/i);
  // "#1", "number 1", "top", "first": not any "1" (e.g. "more than 100").
  if (
    ward &&
    /\b(?:top|first|1st|highest|number one)\b|#\s*1(?!\d)|\b(?:number|no\.?|rank(?:ed)?)\s*1(?!\d)/i.test(
      question.replace(ward[0], ""),
    )
  ) {
    const row = results?.wards[Number(ward[1])].combined[0];
    return {
      text: row
        ? `${displayRoad(row.road)}, segment ${row.index} of ${row.of}, is ranked #${row.combinedRank} in Ward ${ward[1]}’s combined list. Score: ${row.combinedScore} (V/C rank ${row.vcRank} + collision rank ${row.collisionRank}).`
        : `There are no computed combined rankings for Ward ${ward[1]} yet. Import the data to calculate them.`,
    };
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
            ? `${displayRoad(s.road)}, segment ${s.index}, has ${s.collisions} matched collisions${s.maxVolume === undefined ? " and no matched traffic count; it is excluded from rankings" : ""}.`
            : "I couldn’t find that road segment in the loaded analysis. Try the full road name and segment number.",
    };
  }
  const faq = faqs.find((f) => f.keywords.test(question));
  if (faq) return { text: faq.answer, source: faq.source };
  if (results && mentions.roadsOnly.length && compareWords.test(question))
    return {
      text: `Which segments do you mean? Each road is split into numbered segments of about a mile. Name them with a number, for example “${mentions.roadsOnly[0]} segment 2”. The Rankings tab shows every segment number.`,
    };
  if (/score|combined|rank/i.test(question))
    return {
      text: "Each ward is ranked separately, and ties share the best rank (1, 1, 3), as in our Excel tool. The combined score adds the V/C rank and collision rank: the lowest score comes first, and higher V/C breaks a score tie. Only segments with a V/C and at least one matched collision enter the combined list.",
    };
  return {
    text: "I can’t answer that from the data in this analysis, so I won’t guess. Try one of the suggested questions, ask “What’s #1 in Ward 3?”, ask why one segment ranks above another, or ask for collisions on a named road segment.",
  };
}
