// Deep links for chatbot answers. Pure TypeScript.
//
// Every button, tappable name and "How I got this" row under an answer opens
// the exact screen, already set up for the question: the route plus its
// parameters (ward, ranking, map layer, road, glossary term, source, stat).
// The screens read these parameters themselves, so a link opens ready, not at
// its default.
import { glossary } from "../config/glossary";
import type { RankKind } from "./types";

export type DeepLink = { label: string; path: string };

/** One "How I got this" row: what it is, where it lives, and the link. */
export type SourceRow = {
  /** "Crash count" */
  label: string;
  /** "Data → Collisions" */
  place: string;
  path: string;
};

export type MapLayerParam =
  | "hotspots"
  | "combined"
  | "vc"
  | "collisions"
  | "gaps"
  | "segments"
  | "wards";

const q = (params: Record<string, string | number | undefined>) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

/** Paths with their parameters. */
export const links = {
  ranks: (ward: number | "all", list: RankKind) =>
    `/ranks${q({ ward, list })}`,
  map: (p: { layer?: MapLayerParam; ward?: number; road?: string }) =>
    `/search${q(p)}`,
  road: (id: string) => `/road${q({ id })}`,
  glossary: (term: string) => `/about/glossary${q({ term })}`,
  sources: (source: string) => `/about/sources${q({ source })}`,
  data: (topic: DataTopic, stat?: string) => `/data/${topic}${q({ stat })}`,
  watch: "/about/watch",
  excel: "/about/excel",
};

export type DataTopic =
  | "segments"
  | "wards"
  | "lanes"
  | "traffic"
  | "collisions"
  | "capacity";

const listName: Record<RankKind, string> = {
  combined: "combined ranking",
  vc: "V/C ranking",
  collisions: "collision ranking",
};
const wardName = (ward: number | "all") =>
  ward === "all" ? "All wards" : `Ward ${ward}`;

/** Reads "ward 5" from the question. */
export function wardIn(text: string): number | undefined {
  const n = Number(text.match(/\bward\s*#?\s*([1-8])\b/i)?.[1]);
  return n || undefined;
}

/** Which list the question is about, if any. */
export function listIn(text: string): RankKind | undefined {
  const t = text.toLowerCase();
  if (/v\s*\/\s*c|capacity|congest|traffic load|watch (?:line|list)/.test(t))
    return "vc";
  if (/collision|crash|accident|wreck/.test(t)) return "collisions";
  if (/combined|score|overall|priorit|#\s*1|number one|\btop\b|\bfirst\b|\brank/.test(t))
    return "combined";
  return undefined;
}

const isCrash = (t: string) => /collision|crash|accident|wreck/i.test(t);
const asksWhere = (t: string) =>
  /\bwhere\b|\bhotspot|\bmap\b|\bcluster|\bhappen/i.test(t);
const asksRanking = (t: string) =>
  /\bwhich\b|\bwhat (?:are|is) the\b|\btop\b|\bmost\b|\bhighest\b|\bworst\b|\bbusiest\b|#\s*1|\bnumber one\b|\bfirst\b|\brank|\blist\b|\bfewest\b|\blowest\b/i.test(
    t,
  );
const asksDefinition = (t: string) =>
  /\bwhat (?:is|are|does|do)\b|\bmean(?:s|ing)?\b|\bdefin|\bexplain|\bhow (?:is|are|do you|does)\b.*\b(?:calculat|work|count|measur|figur|decid|place)/i.test(
    t,
  );
const asksData = (t: string) =>
  /\bdata\b|\bsource|\bcome from\b|\bcame from\b|\bhow many\b|\bfiles?\b|\brecords?\b|\bdataset\b|\bcounts?\b|\bcounted\b/i.test(
    t,
  );
const asksWatch = (t: string) =>
  /\bwatch (?:line|list)\b|close to capacity|near(?:ly)? capacity|approaching capacity|over capacity|above capacity|\b0?\.8\b/i.test(
    t,
  );
const asksExcel =
  /\b(?:excel tool|xlsm|macro(?:-enabled)? workbook|excel workbook)\b|\b(?:take me|go|open|show me)\b[^?]*\bexcel\b/i;

// Glossary terms the question can name, with the spellings people use.
// Longer or more specific spellings first.
const termAliases: { re: RegExp; term: string }[] = [
  { re: /\bv\s*\/\s*c rank/i, term: "V/C rank" },
  { re: /\bcollision rank|\bcrash rank/i, term: "Collision rank" },
  { re: /\bcombined score|\bscore\b/i, term: "Combined score" },
  { re: /\bcombined rank/i, term: "Combined rank" },
  { re: /\bwatch line\b/i, term: "Watch line" },
  { re: /\bover capacity\b/i, term: "Over capacity" },
  { re: /\bv\s*\/\s*c\b|volume.to.capacity/i, term: "V/C ratio" },
  { re: /\blos\s*e\b|level of service/i, term: "LOS E" },
  { re: /\bcapacity\b/i, term: "Capacity (LOS E)" },
  { re: /\bvpd\b|vehicles per day|\bvolume\b/i, term: "Volume (vpd)" },
  { re: /\bhighest count\b/i, term: "Highest count" },
  { re: /\bacog\b/i, term: "ACOG" },
  { re: /\bfiscal year\b|\bfy\s*\d{2}\b|\bfy\b/i, term: "Fiscal year (FY)" },
  { re: /\bcrash placement\b|\bplaced?\b.*\bcrash|\bcrash\w*\b.*\bplaced?\b/i, term: "Crash placement" },
  { re: /\bintersection crash/i, term: "Intersection crash" },
  { re: /\bcollector\b/i, term: "Collector road" },
  { re: /\barterial\b/i, term: "Arterial road" },
  { re: /\bunranked\b|\bnot ranked\b/i, term: "Unranked segment" },
  { re: /\blane check/i, term: "Lane check" },
  { re: /\bties?\b|\btied\b/i, term: "Tie" },
  { re: /\bsegments?\b/i, term: "Segment" },
  { re: /\bhotspot|\bheat map/i, term: "Heat map / hotspot" },
  { re: /\bcitywide\b|\ball wards\b/i, term: "Citywide" },
  { re: /\bcollision\b|\bcrash\b/i, term: "Collision / crash" },
  { re: /\bwards?\b/i, term: "Ward" },
];

const glossaryTerms = new Set(glossary.map((g) => g.term));

/** The glossary term the text is about (first match), if it exists. */
export function termIn(text: string): string | undefined {
  for (const a of termAliases)
    if (a.re.test(text) && glossaryTerms.has(a.term)) return a.term;
  return undefined;
}

/** The Data page a data question is about. */
export function dataTopicIn(text: string): DataTopic | undefined {
  const t = text.toLowerCase();
  if (isCrash(t)) return "collisions";
  if (/\blanes?\b/.test(t)) return "lanes";
  if (/capacity|\bacog\b|los\s*e/.test(t)) return "capacity";
  if (/traffic|\bcounts?\b|volume|\bvpd\b|counter/.test(t)) return "traffic";
  if (/\bwards?\b|boundar/.test(t)) return "wards";
  if (/segments?|\bmiles?\b|\broads?\b|streets?/.test(t)) return "segments";
  return undefined;
}

const topicTitle: Record<DataTopic, string> = {
  segments: "Road segments",
  wards: "City Council wards",
  lanes: "Lane counts",
  traffic: "Traffic counts",
  collisions: "Collisions",
  capacity: "Road capacity",
};

/**
 * Buttons under an answer, most useful first, at most 3. Each opens its
 * screen already set up (ward, list, layer, term). `extra` are the app
 * guide's links for "how do I…" questions, used after the specific ones.
 */
export function answerLinks(
  question: string,
  answer = "",
  extra: DeepLink[] = [],
): DeepLink[] {
  const out: { link: DeepLink; score: number }[] = [];
  const add = (score: number, label: string, path: string) => {
    if (!out.some((o) => o.link.path === path))
      out.push({ link: { label, path }, score });
  };
  const ward = wardIn(question);
  const list = listIn(question) ?? (ward ? listIn(answer) : undefined);
  const crash = isCrash(question);
  const where = asksWhere(question);
  // "How do I export the rankings?" is about the app, not a list: the app
  // guide's button answers it.
  const howTo =
    /\bhow (?:do|can|would) (?:i|we|you)\b|\bwhere (?:do|can) i\b|\bwhere is (?:the )?(?:button|setting|option)/i.test(
      question,
    ) && extra.length > 0;
  const ranking = !howTo && (asksRanking(question) || !!ward);
  const define = asksDefinition(question);
  const scope: number | "all" = ward ?? "all";

  if (asksExcel.test(question)) add(100, "Open the Excel tool", links.excel);

  // "Where are the crashes in Ward 5": the hotspot map first, then the list.
  if (crash && where)
    add(
      90,
      ward ? `See Ward ${ward} crash hotspots` : "See crash hotspots",
      links.map({ layer: "hotspots", ward }),
    );
  if (list && (ranking || (crash && where)) && !define)
    add(
      crash && where ? 80 : 88,
      ward
        ? `${wardName(ward)} ${listName[list]}`
        : `All wards ${listName[list]}`,
      links.ranks(scope, list),
    );
  // V/C or a ranked list on the map, for the same ward.
  if (list && ranking && !define && !(crash && where))
    add(
      60,
      ward
        ? `See Ward ${ward} ${list === "vc" ? "V/C" : list === "collisions" ? "collisions" : "rankings"} on the map`
        : `See ${list === "vc" ? "V/C" : list === "collisions" ? "collisions" : "rankings"} on the map`,
      links.map({ layer: list, ward }),
    );
  if (asksWatch(question)) add(85, "Open the Watch list", links.watch);

  const term = termIn(question);
  if (term && (define || (!out.length && !extra.length)))
    add(define ? 95 : 40, `${term} in the Glossary`, links.glossary(term));

  const topic = dataTopicIn(question);
  if (topic && asksData(question))
    add(
      define ? 70 : 75,
      `Data: ${topicTitle[topic]}`,
      links.data(topic),
    );

  // The guide's page buttons ("Open Data layers"), unless a specific link
  // already opens the same screen.
  const base = (path: string) => path.split("?")[0];
  for (const [i, l] of extra.entries())
    if (
      !out.some((o) => base(o.link.path) === base(l.path)) &&
      // A general "Open the Menu" never pushes out a specific button.
      !(base(l.path) === "/menu" && (out.length || extra.length > 1))
    )
      add(50 - i, l.label, l.path);

  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((o) => o.link);
}

/** A piece of answer text: plain, a link, or a number with an explanation. */
export type TextPiece =
  | { text: string }
  | { text: string; path: string }
  | { text: string; explain: { kind: "vc" | "collisions"; id?: string } };

// Page names an answer can mention, and where they open.
const pageNames: { re: RegExp; path: string }[] = [
  { re: /Watch list/, path: links.watch },
  { re: /Glossary/, path: "/about/glossary" },
  { re: /Data layers/, path: "/search?panel=layers" },
  { re: /Excel tool/, path: links.excel },
  { re: /Key findings/, path: "/about/findings" },
  { re: /At a glance/, path: "/glance" },
  { re: /Crash reasons/, path: "/about/reasons" },
  { re: /Data in this analysis/, path: "/about/data" },
  { re: /Notes on the data/, path: "/about/recommendations" },
  { re: /Year by year/, path: "/about/yearly" },
  { re: /Timeline/, path: "/about/timeline" },
  { re: /Google Colab/, path: "/about/colab" },
  { re: /\bSources\b/, path: "/about/sources" },
  { re: /\bRankings\b/, path: "/ranks" },
];

/**
 * Splits answer text into pieces: road names (→ road page), "Ward N" (→ that
 * ward's list), page names (→ the page), and V/C ratios and crash counts
 * (→ the explanation sheet, for the one road the line names, if any).
 */
export function linkifyText(
  text: string,
  roads: { id: string; label: string }[],
  list: RankKind = "combined",
): TextPiece[] {
  type Hit = { at: number; end: number; piece: TextPiece };
  const pieces: TextPiece[] = [];
  for (const line of text.split(/(\n)/)) {
    if (line === "\n") {
      pieces.push({ text: line });
      continue;
    }
    const hits: Hit[] = [];
    const free = (at: number, end: number) =>
      !hits.some((h) => at < h.end && end > h.at);
    const sorted = [...roads].sort((a, b) => b.label.length - a.label.length);
    const named: string[] = [];
    for (const r of sorted) {
      let from = 0;
      for (;;) {
        const at = line.indexOf(r.label, from);
        if (at < 0) break;
        const end = at + r.label.length;
        if (free(at, end)) {
          hits.push({ at, end, piece: { text: r.label, path: links.road(r.id) } });
          if (!named.includes(r.id)) named.push(r.id);
        }
        from = end;
      }
    }
    // Numbers belong to a road only when the line names exactly one.
    const id = named.length === 1 ? named[0] : undefined;
    const scan = (
      re: RegExp,
      make: (m: RegExpExecArray) => { at: number; text: string; piece: TextPiece } | null,
    ) => {
      for (const m of line.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))) {
        const made = make(m as RegExpExecArray);
        if (!made) continue;
        const end = made.at + made.text.length;
        if (free(made.at, end)) hits.push({ at: made.at, end, piece: made.piece });
      }
    };
    // "V/C 1.06", "V/C of 0.97", "V/C ratio is 1.06", "(V/C 1.06)".
    scan(/V\/C(?: ratio)?(?: (?:of|is|was|at))?:? (\d+(?:\.\d+)?)/i, (m) => {
      const n = m[1];
      const at = (m.index ?? 0) + m[0].length - n.length;
      return { at, text: n, piece: { text: n, explain: { kind: "vc", id } } };
    });
    // "666 crashes", "1,204 collisions".
    // Plural counts only ("top 10 crash segments" isn't a count), or "1 crash".
    scan(/\b(?:(?:\d{1,3}(?:,\d{3})+|\d+) (?:police-recorded )?(?:crashes|collisions)|1 (?:police-recorded )?(?:crash|collision))\b(?! segment)/i, (m) => {
      const at = m.index ?? 0;
      return {
        at,
        text: m[0],
        piece: { text: m[0], explain: { kind: "collisions", id } },
      };
    });
    scan(/\bWard ([1-8])\b/, (m) => ({
      at: m.index ?? 0,
      text: m[0],
      piece: { text: m[0], path: links.ranks(Number(m[1]), list) },
    }));
    for (const p of pageNames)
      scan(p.re, (m) => ({
        at: m.index ?? 0,
        text: m[0],
        piece: { text: m[0], path: p.path },
      }));
    hits.sort((a, b) => a.at - b.at);
    let pos = 0;
    for (const h of hits) {
      if (h.at > pos) pieces.push({ text: line.slice(pos, h.at) });
      pieces.push(h.piece);
      pos = h.end;
    }
    if (pos < line.length) pieces.push({ text: line.slice(pos) });
  }
  // Merge neighbouring plain pieces.
  return pieces.reduce<TextPiece[]>((acc, p) => {
    const last = acc[acc.length - 1];
    if (last && !("path" in last) && !("explain" in last) && !("path" in p) && !("explain" in p))
      last.text += p.text;
    else acc.push({ ...p });
    return acc;
  }, []);
}

/**
 * "How I got this": each source behind the answer as its own row that opens
 * the exact place (the Data page stat, the Sources entry, the Glossary term,
 * the ranked list). Found from the question, the answer and the AI's own
 * source notes.
 */
export function answerSources({
  question,
  answer,
  notes = [],
}: {
  question: string;
  answer: string;
  notes?: string[];
}): SourceRow[] {
  const all = `${question}\n${answer}\n${notes.join("\n")}`;
  const rows: SourceRow[] = [];
  const add = (row: SourceRow) => {
    if (!rows.some((r) => r.path === row.path)) rows.push(row);
  };
  const ward = wardIn(question);
  const list = listIn(question);
  if (list && (asksRanking(question) || ward))
    add({
      label: "Ranks",
      place: `Rankings → ${wardName(ward ?? "all")} · ${list === "vc" ? "V/C ratio" : list === "collisions" ? "Collisions" : "Combined"}`,
      path: links.ranks(ward ?? "all", list),
    });
  if (isCrash(all)) {
    add({
      label: "Crash count",
      place: "Data → Collisions",
      path: links.data("collisions", "collisionsOnRanked"),
    });
    add({
      label: "Crash records",
      place: "Sources → City police crash records",
      path: links.sources("crashes"),
    });
  }
  if (/v\s*\/\s*c|capacity|traffic|volume|vpd|\bcounts?\b/i.test(all)) {
    add({
      label: "Traffic counts",
      place: "Data → Traffic counts",
      path: links.data("traffic", "segmentsWithCount"),
    });
  }
  if (/v\s*\/\s*c|capacity|los\s*e|acog/i.test(all))
    add({
      label: "Capacity",
      place: "Sources → ACOG capacity table",
      path: links.sources("capacity"),
    });
  if (/v\s*\/\s*c/i.test(all))
    add({
      label: "V/C",
      place: "Glossary → V/C ratio",
      path: links.glossary("V/C ratio"),
    });
  if (/watch (?:line|list)|close to capacity/i.test(all))
    add({
      label: "Watch line",
      place: "Glossary → Watch line",
      path: links.glossary("Watch line"),
    });
  if (/\blanes?\b/i.test(all))
    add({
      label: "Lanes",
      place: "Data → Lane counts",
      path: links.data("lanes", "aerialChecks"),
    });
  if (/\bwards?\b|citywide|all wards/i.test(all))
    add({
      label: "Ward lines",
      place: "Sources → City Council ward boundaries",
      path: links.sources("wards"),
    });
  if (/segments?|\bmiles?\b/i.test(all) && !rows.length)
    add({
      label: "Road segments",
      place: "Data → Road segments",
      path: links.data("segments", "segments"),
    });
  const term = termIn(question);
  if (term && asksDefinition(question))
    add({
      label: "Definition",
      place: `Glossary → ${term}`,
      path: links.glossary(term),
    });
  if (asksExcel.test(question))
    add({ label: "Excel tool", place: "Excel tool page", path: links.excel });
  return rows.slice(0, 6);
}
