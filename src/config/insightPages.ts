// Wording for Watch list, Recommendations, Glossary, Downloads and About
// (Menu → About this analysis). Numbers that can be counted from the loaded
// data are filled in live by each page; everything here follows the City's
// rules: no project or construction recommendations, no crash cause or
// severity analysis.

/** V/C levels for the watch list. 0.90 is our suggested early-warning line. */
export const watchLevels = {
  overCapacity: 1,
  watchLine: 0.9,
  earlyWarning: 0.75,
};

export const watchNote =
  "The 0.90 line is our suggested early-warning level. The City can set its own.";

export type Recommendation = {
  title: string;
  /** Takes live numbers from the loaded data. */
  basedOn: (n: {
    overCapacity: number;
    noCount: number;
    noLocation: number;
  }) => string;
  whatToDo: string;
};

const fmt = (n: number) => n.toLocaleString("en-US");
const over = (n: number, noun = "segment") =>
  n === 0
    ? `no ${noun} is`
    : n === 1
      ? `one ${noun} is`
      : `${fmt(n)} ${noun}s are`;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export const recommendationDetails: Recommendation[] = [
  {
    title: "Review the top of each ward list first",
    basedOn: () =>
      "The same few corridors lead on both congestion and crashes, and every ward has a clear #1.",
    whatToDo:
      "Start each ward’s review with its top combined segments. The V/C rank and collision rank on each row show which measure puts a segment near the top.",
  },
  {
    title: "Re-count where it matters",
    basedOn: (n) =>
      `${capital(over(n.overCapacity))} over capacity, and ${fmt(n.noCount)} segments have no traffic count at all.`,
    whatToDo:
      "Confirm the over-capacity reading with a fresh count, and schedule counts on uncounted segments so they can join the rankings.",
  },
  {
    title: "Track a yearly watch line at V/C 0.90",
    basedOn: (n) =>
      `${n.overCapacity ? "Only " : ""}${over(n.overCapacity, "road")} over capacity, but others are close.`.replace(
        /^./,
        (c) => c.toUpperCase(),
      ),
    whatToDo:
      "After each year’s counts, rerun the rankings and check the Watch list: segments at or above 0.90, and the early-warning group from 0.75 to 0.90.",
  },
  {
    title: "Improve data at the source",
    basedOn: (n) =>
      `1 count typo, 2 blank counts and ${fmt(n.noLocation)} crashes with no usable location.`,
    whatToDo:
      "Record traffic counts as numbers and check them before they’re shared, and make sure every crash report has a street, cross street or map location.",
  },
];

export const glossary: { term: string; definition: string }[] = [
  {
    term: "V/C ratio",
    definition:
      "Volume over capacity: the highest daily traffic count on a segment divided by how many vehicles a day the road is built to carry. 0.50 means half full; 1.0 means at capacity; above 1.0 means more traffic than the road is built for.",
  },
  {
    term: "Capacity",
    definition:
      "How many vehicles a day a road can carry, based on its number of lanes and type (for example, a 2-lane arterial). We take it from the ACOG table.",
  },
  {
    term: "ACOG",
    definition:
      "The Association of Central Oklahoma Governments, the regional planning agency. Its guidelines list the daily capacity of each kind of road.",
  },
  {
    term: "LOS E",
    definition:
      "Level of Service E: the busiest a road can be while traffic still moves, on a scale from A (free flowing) to F (stop and go). We use the LOS E capacity, as the City asked.",
  },
  {
    term: "Segment",
    definition:
      "A piece of a road about one mile long, usually from one major intersection to the next. Each road is split into numbered segments so they can be compared fairly.",
  },
  {
    term: "Collector road",
    definition:
      "A smaller road that gathers traffic from neighborhoods and feeds it to the main roads (arterials). The City asked us to leave collector roads out of the rankings.",
  },
  {
    term: "Combined score",
    definition:
      "A segment’s V/C rank plus its collision rank in the same ward. The lowest score ranks first: 2nd in collisions and 4th in V/C makes a score of 6.",
  },
  {
    term: "Tie",
    definition:
      "When two segments have exactly the same value, they share a rank, and the next rank is skipped (1, 1, 3). In a combined-score tie, the segment with the higher V/C is listed first.",
  },
];

/** Links to tools that live online rather than in the app. */
export const colabLink = {
  name: "Google Colab",
  about:
    "The same analysis as the Excel tool, run in a browser. Open Colab, start a new notebook and paste the code from the step-by-step guide. Both give identical results.",
  url: "https://colab.research.google.com",
};

export const team = {
  names: ["Chloé Li", "Nicole Nguyen", "Mariazucena Gonzalez"],
  course: "MIS 3213-002 Group #5",
  dataThrough: "City data through FY26; crashes through Aug 11, 2026",
};
