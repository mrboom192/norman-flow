// Road names and road lists in chatbot answers. Pure TypeScript.
//
// Answers never show the internal segment key ("CLASSEN BLVD | 03"): keys are
// rewritten as "Classen Blvd (SH-9 → 12th Ave NE/SE)". The answer is then split
// into blocks so each named road can get its own line with buttons (road page,
// View in Rankings, View on map).
import { displayRoad } from "./roads";
import type { RankKind, Segment } from "./types";

type Named = Pick<Segment, "id" | "road" | "index" | "from" | "to">;

/** "Classen Blvd (SH-9 → 12th Ave NE/SE)", or "Classen Blvd, segment 3". */
export function roadLabel(s: Named) {
  // One style everywhere: "12th Ave NE/SE · Alameda St → Robinson St".
  return s.from && s.to
    ? `${displayRoad(s.road)} · ${displayRoad(s.from)} → ${displayRoad(s.to)}`
    : `${displayRoad(s.road)} · Segment ${s.index}`;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * Replaces segment keys in free text with their road label. Handles the key
 * in [[double brackets]] (how the AI is asked to name segments), the bare key
 * in any case ("Classen Blvd | 03", "CLASSEN BLVD | 3"), and SH-9 spellings.
 * Returns the new text and the ids it replaced, in order.
 */
export function replaceSegmentIds(text: string, segments: Named[]) {
  const ids: string[] = [];
  const byKey = new Map<string, Named>();
  const keyOf = (road: string, index: number) =>
    `${road.toUpperCase().replace(/\s+/g, " ").trim()}|${index}`;
  for (const s of segments) {
    byKey.set(keyOf(s.road, s.index), s);
    byKey.set(keyOf(displayRoad(s.road), s.index), s);
  }
  const hit = (s: Named | undefined, whole: string) => {
    if (!s) return whole;
    if (!ids.includes(s.id)) ids.push(s.id);
    return roadLabel(s);
  };
  // [[KEY]] first: the brackets make the key unambiguous.
  let out = text.replace(
    /\[\[([^\]|]+?)\s*\|\s*0*(\d+)\s*\]\]/g,
    (whole, road, n) => hit(byKey.get(keyOf(road, Number(n))), whole),
  );
  // Bare keys: try every road name (longest first, so "12TH AVE NE/SE" wins
  // over "12TH AVE"), with or without the leading zero.
  const roads = [
    ...new Set(segments.flatMap((s) => [s.road, displayRoad(s.road)])),
  ].sort((a, b) => b.length - a.length);
  for (const road of roads) {
    const pattern = new RegExp(
      `(^|[^A-Za-z0-9])(${escape(road)})\\s*\\|\\s*0*(\\d+)(?![0-9])`,
      "gi",
    );
    out = out.replace(
      pattern,
      (whole, lead: string, name: string, n: string) => {
        const s = byKey.get(keyOf(name, Number(n)));
        return s ? lead + hit(s, whole) : whole;
      },
    );
  }
  return { text: out, ids };
}

/**
 * Models sometimes write a list on one line ("two segments: - A: … - B: …").
 * Puts each item that starts with a road on its own "- " line, and moves a
 * closing sentence after the last item onto its own line.
 */
function splitInlineLists(text: string, labels: { label: string }[]) {
  if (!labels.length) return text;
  const item = new RegExp(
    `\\s+[-•]\\s+(?=${labels.map((l) => escape(l.label)).join("|")})`,
  );
  return text
    .split("\n")
    .map((line) => {
      if (bullet.test(line)) return line;
      const parts = line.split(item);
      if (parts.length < 2) return line;
      const [lead, ...items] = parts;
      const last = items.pop()!;
      const tail = last.match(/^(.*?[.!])\s+([A-Z].*)$/);
      return [
        lead,
        ...items.map((x) => `- ${x}`),
        ...(tail ? [`- ${tail[1]}`, tail[2]] : [`- ${last}`]),
      ].join("\n");
    })
    .join("\n");
}

export type AnswerBlock =
  | { type: "text"; text: string }
  | { type: "road"; id: string; label: string; detail?: string };

const bullet = /^\s*(?:[-•*·]|\d{1,2}[.)])\s+/;

/**
 * Splits an answer into text and road blocks. A list line ("- Road (A → B):
 * V/C 0.97") naming one road becomes a road block with the rest of the line as
 * its detail. Roads named inside other text get a road block after the text,
 * so every named road has its own line and buttons.
 */
export function answerBlocks(raw: string, segments: Named[]): AnswerBlock[] {
  const { text } = replaceSegmentIds(raw.replace(/\*\*/g, ""), segments);
  const labels = segments
    .map((s) => ({ id: s.id, label: roadLabel(s) }))
    .sort((a, b) => b.label.length - a.label.length);
  const find = (line: string) => {
    const found: { id: string; label: string; at: number }[] = [];
    let rest = line;
    for (const l of labels) {
      const at = rest.indexOf(l.label);
      if (at < 0) continue;
      found.push({ ...l, at });
      // Blank it out so a shorter label inside it doesn't match again.
      rest =
        rest.slice(0, at) +
        " ".repeat(l.label.length) +
        rest.slice(at + l.label.length);
    }
    return found.sort((a, b) => a.at - b.at);
  };
  const blocks: AnswerBlock[] = [];
  const listed = new Set<string>();
  const inline: { id: string; label: string }[] = [];
  const pushText = (line: string) => {
    const last = blocks[blocks.length - 1];
    if (last?.type === "text") last.text += `\n${line}`;
    else blocks.push({ type: "text", text: line });
  };
  for (const line of splitInlineLists(text, labels).split("\n")) {
    const found = find(line);
    if (bullet.test(line) && found.length === 1) {
      const [{ id, label }] = found;
      const detail = line
        .replace(bullet, "")
        .replace(label, "")
        .replace(/^[\s:,;.–-]+|[\s,;]+$/g, "")
        .trim();
      blocks.push({ type: "road", id, label, detail: detail || undefined });
      listed.add(id);
      continue;
    }
    pushText(line);
    for (const f of found)
      if (!inline.some((x) => x.id === f.id)) inline.push(f);
  }
  // Trim blank lines at the edges of text blocks; drop empty ones.
  const tidy = blocks
    .map((b) =>
      b.type === "text"
        ? { ...b, text: b.text.replace(/^\s*\n|\n\s*$/g, "").trim() }
        : b,
    )
    .filter((b) => b.type === "road" || b.text);
  for (const f of inline)
    if (!listed.has(f.id)) {
      tidy.push({ type: "road", id: f.id, label: f.label });
      listed.add(f.id);
    }
  return tidy;
}

/**
 * Which ranking and ward "View in Rankings" opens for roads in an answer,
 * from the question (and answer): a named ward or citywide; V/C, collisions or
 * combined.
 */
export function rankTarget(
  question: string,
  answer = "",
): { kind?: RankKind; ward: number | "all" } {
  const ward = Number(question.match(/\bward\s*([1-8])\b/i)?.[1]);
  const q = question.toLowerCase();
  const kind: RankKind | undefined =
    /v\/c|v\s*\/\s*c|capacity|congest|traffic load|watch line|\b0?\.8/.test(q)
      ? "vc"
      : /collision|crash/.test(q)
        ? "collisions"
        : /combined|score|#\s*1|number one|\btop\b|\bfirst\b|\brank/.test(q)
          ? "combined"
          : /v\/c/i.test(answer)
            ? "vc"
            : undefined;
  return { kind, ward: ward || "all" };
}
