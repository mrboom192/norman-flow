// Wording for Watch list, Recommendations, Glossary, Downloads and About
// (Menu → About this analysis). Numbers that can be counted from the loaded
// data are filled in live by each page; everything here follows the City's
// rules: no project or construction recommendations, no crash cause or
// severity analysis.
import { displayRoad } from "../analysis/roads";
import {
  watchLineLabel,
  watchLineRecommendation,
} from "./watchLine";

export { watchLevels } from "./watchLine";

export const watchNote = `${watchLineLabel} is our suggested watch line. Set your own above; it’s saved for you (and with your account when signed in).`;

export type OverCapacitySegment = {
  road: string;
  from?: string;
  to?: string;
  vc: number;
};
export type RecommendationNumbers = {
  /** Ranked segments at V/C 1.0 or more, highest first. */
  overCapacity: OverCapacitySegment[];
  /** Ranked segments from the watch line up to (not including) over capacity. */
  nearCapacity: number;
  noCount: number;
  noLocation: number;
};

export type Recommendation = {
  title: string;
  /** Takes live numbers from the loaded data. */
  basedOn: (n: RecommendationNumbers) => string;
  whatToDo: string;
};

const fmt = (n: number) => n.toLocaleString("en-US");
const segmentName = (s: OverCapacitySegment) =>
  `${displayRoad(s.road)}${s.from && s.to ? ` · ${displayRoad(s.from)} → ${displayRoad(s.to)}` : ""}`;
function overCapacityText(list: OverCapacitySegment[]) {
  if (!list.length) return "No ranked segment is over capacity";
  if (list.length === 1)
    return `${segmentName(list[0])} is the only segment over capacity (${list[0].vc.toFixed(2)})`;
  return `${fmt(list.length)} segments are over capacity, led by ${segmentName(list[0])} (${list[0].vc.toFixed(2)})`;
}

/** The first line of Notes on the data (the City's brief). */
export const notesIntro =
  "The City asked for ranked lists, not recommendations. These notes are only about improving the data behind the lists.";

export const recommendationDetails: Recommendation[] = [
  {
    title: "Review the top of each ward list first",
    basedOn: () =>
      "The same corridors lead on congestion and crashes, and every ward has a clear #1.",
    whatToDo:
      "Start each ward’s review with its top combined segments. The V/C rank and collision rank on each row show which measure puts a segment near the top.",
  },
  {
    title: "Re-count where it matters",
    basedOn: (n) =>
      `${overCapacityText(n.overCapacity)}, and ${fmt(n.noCount)} segments have no count.`,
    whatToDo:
      "Confirm the over-capacity reading with a fresh count, and schedule counts on uncounted segments so they can join the rankings.",
  },
  {
    title: watchLineRecommendation,
    basedOn: (n) =>
      `${fmt(n.nearCapacity)} more segment${n.nearCapacity === 1 ? " is" : "s are"} between ${watchLineLabel} and 0.99.`,
    whatToDo: `After each year’s counts, rerun the rankings and check the Watch list: segments at V/C ${watchLineLabel} and up.`,
  },
  {
    title: "Improve data at the source",
    basedOn: (n) =>
      `1 count typo, 2 blank counts and ${fmt(n.noLocation)} crashes with no usable location.`,
    whatToDo:
      "Record traffic counts as numbers and check them before they’re shared, and make sure every crash report has a street, cross street or map location.",
  },
];

/**
 * The Google Colab tool. The notebook link opens the copy in this public
 * GitHub repository as a read-only Colab notebook; swap in a Drive share link
 * here if the team prefers.
 */
export const colab = {
  notebookUrl:
    "https://colab.research.google.com/github/mrboom192/norman-flow/blob/main/assets/data/downloads/Norman_Flow_Rankings_Tool_clean.ipynb",
  openNote:
    "Opens a read-only copy. In Colab, choose File → Save a copy in Drive, then run the cells from top to bottom.",
  downloadNote:
    "Upload it at colab.research.google.com → File → Upload notebook.",
  /** Section title everywhere (Menu, Resources, search, tours, Glossary). */
  title: "Google Colab",
  description:
    "These are the steps we used to build the rankings, maps and files in this app from the City’s data. It’s here to show how the work was done. The City doesn’t need to use it. To update rankings each year, use the Excel tool or this app.",
};

/**
 * About Norman Flow (Menu → About). Each member's email opens
 * mail (mailto:) and phone opens the dialer (tel:); leave one blank ("") to
 * hide it.
 */
export const team = {
  members: [
    {
      name: "Chloé Li",
      email: "Halazxia@ou.edu",
      phone: "(405) 967-3059",
      study: ["Majors: Accounting, Finance, MIS", "Minor: Economics"],
    },
    {
      name: "Nicole Nguyen",
      email: "Nicole.n.nguyen-2@ou.edu",
      phone: "(405) 924-2483",
      study: ["Major: Accounting", "Minor: MIS"],
    },
    {
      name: "Mariazucena Gonzalez",
      email: "Mariazucena.Gonzalez-1@ou.edu",
      phone: "(405) 968-5399",
      study: ["Major: MIS"],
    },
  ] as TeamMember[],
  course: "MIS 3213-002 Group #5",
};
export type TeamMember = {
  name: string;
  email: string;
  phone: string;
  /** Majors and minors, one line each. */
  study?: string[];
};

/** A tel: link with only the digits (and a leading +). */
export function telLink(phone: string) {
  const digits = phone.replace(/[^\d+]/g, "");
  return `tel:${digits}`;
}
