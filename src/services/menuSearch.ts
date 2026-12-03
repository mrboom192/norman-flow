/**
 * Menu search that understands what people mean. Pure.
 *
 * - Intents: phrases people use for a place ("pothole", "road breaking
 *   apart" → Send feedback; "what does V/C mean" → Glossary; "worst road" →
 *   Rankings), each with a one-line reason.
 * - Words: every word typed is looked for in an item's title, subtitle,
 *   section and keywords, through a synonym list ("definitions" →
 *   glossary), and with small typos forgiven ("glosary").
 * - The best 3 come back, each with why it matched.
 *
 * `matchesQuery` (every word appears) is kept for simple lists.
 */
export type Searchable = {
  title: string;
  subtitle?: string;
  section: string;
  keywords?: string;
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9/]+/g, " ")
    .trim();

export function matchesQuery(item: Searchable, query: string) {
  const words = fold(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const haystack = fold(
    [item.title, item.subtitle, item.section, item.keywords].join(" "),
  );
  return words.every((word) => haystack.includes(word));
}

/** What people say, the Menu item (by key) they mean, and why. */
export const menuIntents: { re: RegExp; key: string; reason: string }[] = [
  {
    re: /\b(?:pot ?holes?|road (?:is )?(?:breaking|broken|cracked|crumbling|falling apart|damaged?)|breaking apart|crack(?:ed|s)? in|signals? (?:out|broken|not working)|street ?lights?|report (?:a|an|the)?\s*(?:problem|issue|road)|complain|tell the city|contact the city|feedback)\b/,
    key: "feedback",
    reason: "Tell the City about road damage, signals or this app.",
  },
  {
    re: /\b(?:definitions?|define|glossary|what (?:does|do|is|are) .+ mean|meaning of|terms?|jargon|what is v ?\/? ?c|what is los ?e)\b/,
    key: "glossary",
    reason: "Plain-word definitions of V/C, LOS E and every other term.",
  },
  {
    re: /\b(?:crash(?:es)?|collisions?|accidents?|wrecks?|police reports?)\b/,
    key: "crashes",
    reason: "Police-recorded crashes by segment, ward and year.",
  },
  {
    re: /\b(?:upload|import|add (?:new )?(?:data|files?|counts?)|new (?:data|files?|year)|update (?:the )?(?:data|rankings)|re ?rank)\b/,
    key: "import",
    reason: "Add new data and re-rank the lists.",
  },
  {
    re: /\b(?:dark|night mode|light mode|black background)\b/,
    key: "dark",
    reason: "Turn Dark mode on or off (Settings).",
  },
  {
    re: /\b(?:theme|colou?rs?|font|text size|bigger text|larger text|easy read|dyslexi\w*|appearance|bold)\b/,
    key: "appearance",
    reason: "App color, font and text size (Settings).",
  },
  {
    re: /\b(?:worst|busiest|most (?:congested|crowded|crashes|dangerous)|top (?:roads?|segments?|10|ten)|rank(?:ed|ing|ings)?|lists?|which roads?)\b/,
    key: "rankings",
    reason: "The ranked lists for each ward.",
  },
  {
    re: /\b(?:watch ?list|close to capacity|near(?:ly)? (?:full|capacity)|over capacity)\b/,
    key: "watch",
    reason: "Roads close to or over capacity.",
  },
  {
    re: /\b(?:how (?:is|are) .+ (?:calculated|ranked|scored)|why .+ rank|score|calculat\w*|formula|v ?\/ ?c ratio)\b/,
    key: "score",
    reason: "How a score is calculated, with a real example.",
  },
  {
    re: /\b(?:map|where is (?:a |the )?(?:road|street)|find (?:a |my )?(?:road|street)|satellite|map style)\b/,
    key: "map",
    reason: "Every road segment on a map of the wards.",
  },
  {
    re: /\b(?:tours?|tutorial|walk ?through|how (?:do i|to) use|getting started|help)\b/,
    key: "tutorial",
    reason: "A guided tour of the app.",
  },
  {
    re: /\b(?:install|home screen|add to home|app icon|offline)\b/,
    key: "install",
    reason: "Put Norman Flow on your home screen.",
  },
  {
    re: /\b(?:password|sign ?in|log ?in|log ?out|sign ?out|username|my account|email)\b/,
    key: "account",
    reason: "Sign in, your name, username and password.",
  },
  {
    re: /\b(?:sources?|where .+ (?:data|numbers?) come from|data from)\b/,
    key: "sources",
    reason: "Where every number comes from.",
  },
];

/** Words people use for words in Menu items. */
const synonyms: Record<string, string[]> = {
  definition: ["glossary"],
  definitions: ["glossary"],
  define: ["glossary"],
  dictionary: ["glossary"],
  words: ["glossary"],
  accident: ["crash"],
  accidents: ["crashes"],
  wreck: ["crash"],
  collisions: ["crashes"],
  collision: ["crash"],
  traffic: ["v/c", "counts"],
  congestion: ["v/c", "capacity"],
  congested: ["v/c", "capacity"],
  busy: ["v/c"],
  worst: ["rankings"],
  best: ["rankings"],
  upload: ["import", "add"],
  colour: ["color"],
  theme: ["appearance", "color"],
  dark: ["dark"],
  night: ["dark"],
  bigger: ["text size"],
  larger: ["text size"],
  login: ["sign in", "account"],
  profile: ["account"],
  help: ["tours"],
  guide: ["tours"],
  history: ["timeline"],
  pothole: ["feedback"],
  potholes: ["feedback"],
  complaint: ["feedback"],
  report: ["feedback"],
};

const stopWords = new Set(
  "a an the of to in on for and or how do does i is are what where which why can my me show find it this that with about".split(
    " ",
  ),
);

/** Edit distance, for small typos. */
function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}
const typoOk = (word: string, target: string) =>
  word.length >= 4 && distance(word, target) <= (word.length >= 7 ? 2 : 1);

export type MenuHit<T> = { item: T; score: number; reason: string };

/** The best matches for what was typed (3 by default), each with a reason. */
export function searchMenu<T extends Searchable & { key: string }>(
  items: readonly T[],
  query: string,
  limit = 3,
): MenuHit<T>[] {
  const q = fold(query);
  if (!q) return [];
  const hits = new Map<string, MenuHit<T>>();
  const add = (item: T, score: number, reason: string) => {
    const old = hits.get(item.key);
    if (!old || score > old.score) hits.set(item.key, { item, score, reason });
  };
  // What people mean.
  for (const intent of menuIntents)
    if (intent.re.test(q)) {
      const item = items.find((i) => i.key === intent.key);
      if (item) add(item, 100, intent.reason);
    }
  // The words typed (with synonyms and small typos).
  const words = q.split(" ").filter((w) => w && !stopWords.has(w));
  if (words.length)
    for (const item of items) {
      const title = fold(item.title);
      const rest = fold([item.subtitle, item.section, item.keywords].join(" "));
      const titleWords = title.split(" ");
      const allWords = `${title} ${rest}`.split(" ");
      let score = 0;
      let matched = 0;
      let why = "";
      for (const word of words) {
        const forms = [word, ...(synonyms[word] ?? [])];
        if (forms.some((f) => title.includes(f))) {
          // A title that starts with the word ("offic" → Official versions) ranks first.
          score += forms.some((f) => title.startsWith(f)) ? 12 : 10;
          matched++;
          why ||= `Matches “${word}”.`;
        } else if (forms.some((f) => rest.includes(f))) {
          score += 6;
          matched++;
          why ||= `About “${word}”.`;
        } else {
          const near = [...titleWords, ...allWords].find((t) => typoOk(word, t));
          if (near) {
            score += 4;
            matched++;
            why ||= `Close to “${word}”: ${item.title}.`;
          }
        }
      }
      // Most of the words have to match.
      if (matched && matched >= Math.ceil(words.length / 2))
        add(item, score * (matched / words.length), why);
    }
  return [...hits.values()]
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .slice(0, limit);
}

/** What guests and regular accounts see when they search for an admin tool. */
export const adminOnlyNote = "That’s for City admin accounts.";

// Words for the admin tools (Finalize data, Official versions, the Inbox,
// the watch line, Update data). Matched as whole words or their start, so
// "final", "offic" and "inbo" count.
const adminTerms = [
  "final", "finalize", "finalise", "finalized", "official", "publish",
  "revert", "restore", "base data", "year selector", "inbox", "messages",
  "watch line", "threshold", "0 80", "upload", "import", "excel", "colab",
  "timeline", "admin",
];

/** Whether a search is for an admin-only tool (for the "That's for City admin accounts." note). */
export function isAdminWord(query: string) {
  const q = fold(query);
  if (!q) return false;
  if (adminTerms.some((t) => t.includes(" ") && q.includes(t))) return true;
  return q
    .split(" ")
    .filter((w) => w.length >= 3)
    .some((w) => adminTerms.some((t) => !t.includes(" ") && (t.startsWith(w) || w.startsWith(t))));
}
