export const normalizeRoad = (road: string) =>
  road
    .toUpperCase()
    .replace(/\./g, "")
    .replace(/(\d+)\s+(ST|ND|RD|TH)\b/g, "$1$2")
    .replace(/\bAVENUE\b/g, "AVE")
    .replace(/\bSTREET\b/g, "ST")
    .replace(/\bROAD\b/g, "RD")
    .replace(/\bBOULEVARD\b/g, "BLVD")
    .replace(/\bDRIVE\b/g, "DR")
    .replace(/\bNORTH\b/g, "N")
    .replace(/\bSOUTH\b/g, "S")
    .replace(/\bEAST\b/g, "E")
    .replace(/\bWEST\b/g, "W")
    .replace(/\s+/g, " ")
    .trim();
export function roadNames(road: string) {
  return [
    normalizeRoad(road.replace(/\([^)]*\)/g, "")),
    ...Array.from(road.matchAll(/\(([^)]+)\)/g), (m) => normalizeRoad(m[1])),
  ]
    .filter(Boolean)
    .flatMap((name) => {
      // A single corridor in the prepared layer can span two named quadrants.
      const pair = name.match(/^(.*) (NE|NW|SE|SW)\/(NE|NW|SE|SW)$/);
      return pair
        ? [name, pair[1] + " " + pair[2], pair[1] + " " + pair[3]]
        : [name];
    });
}
export const sameRoad = (a: string, b: string) =>
  roadNames(a).some((n) => roadNames(b).includes(n));

// Directions and route abbreviations that stay in capitals.
const capsWords = new Set(["N", "S", "E", "W", "NE", "NW", "SE", "SW", "US", "SH"]);
const smallWords = new Set(["OF", "AND", "THE", "AT", "TO"]);
function titleWord(word: string, first: boolean) {
  if (!word || /[a-z]/.test(word)) return word;
  if (capsWords.has(word) || /^[A-Z]+-\d+$/.test(word)) return word;
  if (/^\d+(ST|ND|RD|TH)$/.test(word)) return word.toLowerCase();
  if (!first && smallWords.has(word)) return word.toLowerCase();
  if (/^MC[A-Z]{2,}$/.test(word))
    return "Mc" + word[2] + word.slice(3).toLowerCase();
  return word[0] + word.slice(1).toLowerCase();
}

/**
 * How road and street names are shown in the app: title case, with
 * directions (NE/SE, NW/SW, N) and SH-9 kept in capitals.
 * "12TH AVE NE/SE" → "12th Ave NE/SE", "STATE HWY 9 HWY" → "SH-9".
 * Names that already use lower case (e.g. "End of road") keep their case.
 * Display only: data, keys and matching keep the City's spelling.
 */
export function displayRoad(name: string | undefined | null): string {
  if (!name) return "";
  const text = name.replace(/\bSTATE (?:HWY|HIGHWAY) 9(?: HWY)?\b/gi, "SH-9");
  if (/[a-z]/.test(text.replace(/SH-9/g, ""))) return text;
  return text
    .split(/(\s+)/)
    .map((token, i) =>
      /^\s+$/.test(token)
        ? token
        : token
            .split("/")
            .map((part) => titleWord(part, i === 0))
            .join("/"),
    )
    .join("");
}

/**
 * Rewrites the City's all-caps road names inside free text (chat answers) in
 * display form, longest names first so "12TH AVE NE/SE" wins over "12TH AVE".
 */
export function prettifyRoadNames(text: string, names: Iterable<string>) {
  const list = [...new Set(names)]
    .filter((n) => n && !/[a-z]/.test(n))
    .sort((a, b) => b.length - a.length);
  let out = text.replace(/\bSTATE (?:HWY|HIGHWAY) 9(?: HWY)?\b/gi, "SH-9");
  for (const name of list) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    out = out.replace(
      new RegExp(`(^|[^A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "g"),
      (_, lead) => lead + displayRoad(name),
    );
  }
  return out;
}

/** Every road and street name on the given segments (for prettifyRoadNames). */
export function segmentNames(
  segments: { road: string; from?: string; to?: string }[],
) {
  return segments.flatMap((s) =>
    [s.road, s.from, s.to]
      .filter((n): n is string => Boolean(n))
      .flatMap((n) => [n, ...n.split(" / ")]),
  );
}
