// Wording for the "About this analysis" pages (Menu → About this analysis).
import { cityLinks } from "./cityLinks";
import { watchLineRecommendation } from "./watchLine";
// Sources come from the team's data files and the "Norman Flow: Scripted
// Method (Google Colab)" guide. Numbers that can be counted from the loaded
// data are counted live on each page; numbers here describe steps that happen
// before the files reach the app (cleaning, lane checks) and come from that guide.
// Plain language: the audience has no data background.

export type Source = {
  id: string;
  name: string;
  from: string;
  covers: string;
  gives: string;
  usedFor: string;
  /** Bundled files by name; "acog-pdf" is the ACOG capacity PDF. */
  files: string[];
  note?: string;
  /** A web page for the source (opens in a new tab). */
  link?: string;
};

export const sources: Source[] = [
  {
    id: "traffic",
    name: "City traffic counts",
    from: "City of Norman, collected by ACOG",
    covers:
      "Fiscal years FY19, FY21, FY23, FY25 and FY26 (each runs July 1 to June 30)",
    gives:
      "How many vehicles pass a count location in a day, in both directions. 502 count rows in all; 93 collector-road rows were left out, as the City asked.",
    usedFor:
      "Each segment uses its highest count across all years. That number divided by the road’s capacity is its V/C.",
    files: [
      "ACOG FY19.xlsx",
      "ACOG FY21.xlsx",
      "ACOG FY23.xlsx",
      "ACOG FY25.xlsx",
      "ACOG FY26.xlsx",
      "norman_flow_rankings.csv",
    ],
  },
  {
    id: "crashes",
    name: "City police crash records",
    from: "City of Norman Police Department, through the City",
    covers: "January 1, 2016 to August 11, 2026 (2026 is a partial year)",
    gives:
      "23,595 crash reports with the street, the nearest cross street, and the distance and direction from it.",
    usedFor:
      "Each crash is placed on the road segment where it happened, then counted. These counts are the collision numbers in the rankings.",
    files: ["norman_crash_points.geojson"],
    note: "Crash causes and severity are in the police records but are not used, as the City asked.",
  },
  {
    id: "capacity",
    name: "ACOG capacity table",
    from: "ACOG Guidelines for Roadway Capacity vs. Number of Lanes",
    covers: "LOS E column (2025 plan)",
    gives:
      "How many vehicles a day each type of road can carry, by number of lanes and whether it has a median. The City added 18,900 for a 3-lane road (2 lanes plus a center turn lane).",
    usedFor: "The capacity in V/C.",
    files: ["acog-pdf"],
  },
  {
    id: "centerlines",
    name: "City street centerlines with lanes",
    from: "City of Norman Open Data (Street Centerlines layer)",
    covers: "Every street in Norman, in 8,094 short pieces",
    gives: "Street names, number of lanes, one-way streets and speed limits.",
    usedFor:
      "Cutting the 54 main roads into 383 segments of about a mile, setting each segment’s lanes, and telling whether a crash was at an intersection or along the road.",
    files: ["norman_segments.geojson", "Final_Segments.kmz"],
    link: cityLinks.centerlines,
  },
  {
    id: "wards",
    name: "City Council ward boundaries",
    from: "City of Norman Open Data (Council Wards layer)",
    covers: "All 8 wards; together they make up the city limits",
    gives: "The shape of each ward.",
    usedFor:
      "Putting each segment in the ward or wards it touches. A segment on a ward line is ranked in every ward it touches.",
    files: ["norman_wards.geojson"],
    link: cityLinks.councilWards,
  },
  {
    id: "lane-checks",
    name: "Team aerial and Street View lane checks",
    from: "Our team (LINGGO)",
    covers: "38 of the 144 segments that have a traffic counter",
    gives:
      "The number of lanes we saw on aerial images and Google Street View, where the City map was unclear or the lane layout changed along a segment.",
    usedFor:
      "Where our check differed from the City map, our check sets the road type and capacity.",
    files: ["norman_flow_rankings.csv"],
  },
  {
    id: "city-answers",
    name: "City answers to our questions",
    from: "Email from the City of Norman",
    covers: "Rules for this analysis",
    gives:
      "Leave collector roads out; use 18,900 for a 3-lane road; rebuilt roads use their new layout; Gray St is now two-way.",
    usedFor: "Which roads are ranked and which capacity each one uses.",
    files: [],
  },
];

export type TimelineStep = {
  /** "October 1" for one day, "Oct 3–15" for a range (ranges may overlap). */
  date: string;
  /** Where a stated date comes from. */
  dateSource?: string;
  title: string;
  body: string;
};

export const timeline: TimelineStep[] = [
  {
    date: "October 1",
    title: "Received the City’s files and started exploring the data",
    body: "Traffic counts for five fiscal years, 23,595 police crash records and the ACOG capacity guidelines. We read through every file the same day.",
  },
  {
    date: "Oct 1–7",
    title: "Planned our approach",
    body: "Listed what the City asked for and split the work: data cleaning, segments, rankings and tools.",
  },
  {
    date: "Oct 3–15",
    title: "Cleaned the traffic counts",
    body: "Combined 502 count rows, left out 93 collector rows, and found one typo (“3,3339”) and two counts that were never written down.",
  },
  {
    date: "Oct 6–22",
    title: "Cleaned the crash records",
    body: "Started from 23,595 police records, removed 272 duplicates and 1,638 parking-lot crashes, and placed 180 crashes with bad coordinates using their two street names.",
  },
  {
    date: "Oct 13–31",
    title: "Built the road segments",
    body: "Picked the 54 main roads and cut them into 383 segments of about a mile, using the City’s street centerline map.",
  },
  {
    date: "Oct 20 – Nov 21",
    title: "Wrote the Google Colab notebook",
    body: "Turned every cleaning and ranking step into code that rebuilds the results from the City’s raw files, and tested it until the rebuild matched our results exactly.",
  },
  {
    date: "October 27",
    title: "Started building the Norman Flow app",
    body: "Began the app so City staff could see the rankings on any phone or computer.",
  },
  {
    date: "Nov 3–10",
    title: "Checked lanes by hand",
    body: "Looked at 38 segments on aerial images and Street View, and built the final segment map in Google My Maps.",
  },
  {
    date: "Nov 7–26",
    title: "Built the Excel tool",
    body: "A macro-enabled workbook that rebuilds every ward’s three ranked lists, with a Top 20 per ward, yearly rankings and checks against the notebook.",
  },
  {
    date: "November 14",
    dateSource: "Team decisions recorded in the Colab notebook",
    title: "Agreed how to place crashes",
    body: "A crash coded “at” an intersection counts for both roads; a crash coded “from” an intersection is moved along its own street. Parking-lot crashes and duplicates are left out.",
  },
  {
    date: "November 15",
    dateSource: "Email from the City of Norman",
    title: "City answered our questions",
    body: "The City answered by email: leave collectors out, use 18,900 for a 3-lane road, use the new layout for rebuilt roads, and treat Gray St as two-way.",
  },
  {
    date: "Nov 21–23",
    title: "Ran the rankings",
    body: "Ran the finished notebook on every segment with a traffic count and checked each ward’s lists against the Excel tool.",
  },
  {
    date: "November 24",
    dateSource: "Data handoff README",
    title: "Final data under the City’s rules",
    body: "The corrected export: 119 ranked segments out of 383, with new segment names (for example “12TH AVE NE/SE | 04”).",
  },
  {
    date: "Nov 24 – Dec 1",
    title: "Built the Power BI dashboard",
    body: "Interactive ward rankings, crash trends and a segment map, built from the final results.",
  },
  {
    date: "December 3",
    title: "Finished building the Norman Flow app",
    body: "Rankings, map, chatbot and data pages, so City staff can see and re-run the analysis.",
  },
];

export const lessons: { title: string; body: string }[] = [
  {
    title: "Clean the data before counting",
    body: "272 crash report numbers appeared twice. Counting them would have inflated some roads.",
  },
  {
    title: "Location decides everything",
    body: "1,638 crashes were in parking lots and 532 had no usable location, so they can’t be placed on a road. A crash coded some distance “from” an intersection belongs to its own street, never the cross street.",
  },
  {
    title: "Numbers written as text need care",
    body: "The City writes counts like “NB 2,009vpd - 55mph / SB 1,889vpd - 61mph (3/31/23)”. We add the two directions (3,898) and ignore the speeds and dates. One typo was left out rather than guessed.",
  },
  {
    title: "Maps can be out of date",
    body: "The City’s lane data didn’t always match the road today, so we checked 38 segments by hand. Rebuilt roads use their new layout.",
  },
  {
    title: "Ask the City early",
    body: "Their answers settled which roads to leave out and which capacity to use, before we built anything on top.",
  },
  {
    title: "Make it repeatable",
    body: "Every file can be rebuilt from the City’s own files in Google Colab, and we checked that the rebuild matches our results exactly. Next year the City can rerun it with new counts.",
  },
];

export const strengths: { title: string; body: string }[] = [
  {
    title: "24 ranked lists",
    body: "Each of the 8 wards has three lists: V/C, collisions and combined. There is also a list across all wards, for reference.",
  },
  {
    title: "A repeatable tool",
    body: "The Colab notebook and the Excel tool rebuild every ranking from the City’s raw files. When new results are imported, the app checks every ward rank before anything changes.",
  },
  {
    title: "Verified lanes",
    body: "Every ranked segment’s lanes were verified against City street data or our own aerial and Street View check.",
  },
  {
    title: "Nothing estimated",
    body: "Every number comes from a City file or our documented checks. Segments without data are shown as not ranked instead of being filled in.",
  },
];

export const gaps: { title: string; body: string }[] = [
  {
    title: "Uncounted segments",
    body: "Many segments have no usable traffic count, so they have no V/C and can’t be ranked.",
  },
  {
    title: "Crashes with no usable location",
    body: "532 crash records had no location we could use, so they aren’t on the map or in any count.",
  },
  {
    title: "Counts recorded as text",
    body: "Traffic counts are typed as sentences, not numbers. One had a typo and two were blank, which made them easy to misread.",
  },
  {
    title: "2026 is a partial year",
    body: "Crash records end on August 11, 2026.",
  },
];

/** Notes on the data (the City asked for ranked lists, not recommendations). */
export const recommendations: string[] = [
  "Review the top of each ward’s list first.",
  "Re-count traffic where it matters, including roads with no count.",
  `${watchLineRecommendation}.`,
  "Improve data quality at the source.",
];

export const cityRulesNote =
  "The City asked us to rank and explain only: no road project, construction or engineering recommendations, no crash cause analysis and no crash severity analysis.";

/** Plain text of these pages for the AI chatbot's context. */
/** The About pages as text for the AI. The Timeline and lessons learned are admin-only pages. */
export function aboutText(admin = false) {
  return [
    "## Sources",
    ...sources.map(
      (s) =>
        `${s.name} (${s.from}; ${s.covers}): ${s.gives} Used for: ${s.usedFor}${s.note ? ` ${s.note}` : ""}`,
    ),
    ...(admin
      ? [
          "## Timeline",
          ...timeline.map((t) => `${t.date}: ${t.title}. ${t.body}`),
          "## Lessons learned",
          ...lessons.map((l) => `${l.title}: ${l.body}`),
        ]
      : []),
    "## What's strong",
    ...strengths.map((l) => `${l.title}: ${l.body}`),
    "## What's missing",
    ...gaps.map((l) => `${l.title}: ${l.body}`),
    "## Our ideas: improving the data (only about improving the data behind the lists; never call them recommendations)",
    ...recommendations,
  ].join("\n");
}
