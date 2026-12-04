// Forgiving name matching for "Did you mean…?" in the street lookup and Menu
// search: misspellings ("linsey" → Lindsey St), missing street types
// ("robinson" → Robinson St), abbreviations ("avenue" → Ave, "hwy 9" → SH-9)
// and leading numbers ("12th" → 12th Ave NE/SE). Pure TypeScript.

/** Words that name a street type or direction, folded to one spelling. */
const synonyms: Record<string, string> = {
  street: "st",
  str: "st",
  avenue: "ave",
  av: "ave",
  road: "rd",
  boulevard: "blvd",
  blv: "blvd",
  drive: "dr",
  highway: "hwy",
  lane: "ln",
  parkway: "pkwy",
  place: "pl",
  court: "ct",
  circle: "cir",
  terrace: "ter",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  northeast: "ne",
  northwest: "nw",
  southeast: "se",
  southwest: "sw",
  state: "sh",
};
/** Street types and directions: optional when matching. */
const minor = new Set([
  "st",
  "ave",
  "rd",
  "blvd",
  "dr",
  "hwy",
  "ln",
  "pkwy",
  "pl",
  "ct",
  "cir",
  "ter",
  "way",
  "n",
  "s",
  "e",
  "w",
  "ne",
  "nw",
  "se",
  "sw",
]);

/** Lowercase words, accents and punctuation removed, synonyms folded. */
export function tokens(text: string) {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[’']/g, "")
      // "sh-9", "hwy 9", "highway 9" all read as "sh 9".
      .replace(
        /\b(state\s+hwy|state\s+highway|highway|hwy|sh)[\s-]*(\d+)/g,
        "sh $2",
      )
      // "48 th" → "48th".
      .replace(/\b(\d+)\s+(st|nd|rd|th)\b/g, "$1$2")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .map((w) => synonyms[w] ?? w)
  );
}

/** Edit distance with swapped neighbours counting as one edit. */
export function editDistance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Edits allowed for a typed word of this length. */
const allowed = (length: number) => (length <= 3 ? 0 : length <= 5 ? 1 : 2);

/**
 * How far one typed word is from a name's word: 0 for the same word or a
 * prefix of it, otherwise the edit distance (to the word, or to its start
 * when the typed word is shorter), or Infinity when too far.
 */
function wordCost(typed: string, word: string) {
  if (word === typed || (typed.length >= 2 && word.startsWith(typed))) return 0;
  // Numbers must match exactly ("12th" never finds "24th").
  if (/\d/.test(typed) || /\d/.test(word)) return Infinity;
  const whole = editDistance(typed, word);
  const start =
    typed.length < word.length
      ? editDistance(typed, word.slice(0, typed.length))
      : whole;
  const cost = Math.min(whole, start + 0.5);
  return cost <= allowed(typed.length) ? cost : Infinity;
}

/** Edits from a misspelled long street type or direction, if it's one. */
function misspelledMinor(typed: string) {
  if (typed.length < 4 || /\d/.test(typed)) return undefined;
  let best = Infinity;
  for (const [long, short] of Object.entries(synonyms))
    if (minor.has(short) && long.length >= 4)
      best = Math.min(best, editDistance(typed, long));
  return best <= allowed(typed.length) ? best : undefined;
}

/**
 * A score for how well a typed query matches a name (lower is better), or
 * undefined when it doesn't. Every main word typed must match a word of the
 * name; street types and directions typed may be missing from it.
 */
export function fuzzyScore(query: string, name: string) {
  const typed = tokens(query);
  const words = tokens(name);
  if (!typed.length || !words.length) return undefined;
  let score = 0;
  let main = 0;
  for (const t of typed) {
    const best = Math.min(...words.map((w) => wordCost(t, w)));
    if (best === Infinity) {
      if (minor.has(t)) {
        score += 0.75;
        continue;
      }
      // A misspelled street type or direction ("stret", "avenu"): optional too.
      const typo = misspelledMinor(t);
      if (typo !== undefined) {
        score += 0.75 + typo;
        continue;
      }
      return undefined;
    }
    if (!minor.has(t)) main++;
    score += best;
  }
  if (!main) return undefined;
  // Prefer names with fewer extra words ("Robinson St" over "Robinson St Ext").
  return score + (words.length - typed.length) * 0.05;
}

/** True when every typed word appears as written (the plain search). */
export function plainMatch(query: string, name: string) {
  const typed = tokens(query);
  const hay = tokens(name).join(" ");
  return typed.length > 0 && typed.every((t) => hay.includes(t));
}

/**
 * Up to `limit` "Did you mean…?" suggestions: names the query matches
 * forgivingly, best first, leaving out names that are exactly what was typed.
 */
export function didYouMean(query: string, names: string[], limit = 3) {
  const q = tokens(query).join(" ");
  if (!q) return [];
  return names
    .map((name) => ({ name, score: fuzzyScore(query, name) }))
    .filter(
      (x): x is { name: string; score: number } =>
        x.score !== undefined && tokens(x.name).join(" ") !== q,
    )
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((x) => x.name);
}
