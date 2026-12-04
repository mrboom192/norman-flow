// Glossary (Menu → How it works → Glossary, and Menu search).
import { countYearsText, crashRangeText } from "../analysis/dataYears";
import { watchLineLabel } from "./watchLine";
// Plain-language definitions for readers with no data background. Numbers
// here match the bundled FY26 results; edit the wording here.

export const glossaryCategories = [
  "Traffic & capacity",
  "Crashes",
  "Roads & wards",
  "Rankings",
  "Tools & files",
] as const;
export type GlossaryCategory = (typeof glossaryCategories)[number];

export type GlossaryEntry = {
  term: string;
  category: GlossaryCategory;
  definition: string;
};

export const glossary: GlossaryEntry[] = [
  // Traffic & capacity
  {
    term: "Volume (vpd)",
    category: "Traffic & capacity",
    definition:
      "Vehicles per day on a road, from the City’s ACOG traffic counts.",
  },
  {
    term: "Two-way count / NB, SB, EB, WB",
    category: "Traffic & capacity",
    definition:
      "Counts are taken in each direction (northbound, southbound, eastbound, westbound). We add both directions into one daily total.",
  },
  {
    term: "Highest count",
    category: "Traffic & capacity",
    definition:
      "When a segment has counts from several years (Traffic counts {countYears}), we use the highest one (the City’s rule).",
  },
  {
    term: "Capacity (LOS E)",
    category: "Traffic & capacity",
    definition:
      "How many vehicles per day a road is built to carry, from ACOG’s table by lane type: 2 lanes 17,100 · 2 lanes + center turn lane 18,900 · 4 lanes 34,200 · 4 lanes divided 38,000 · one-way 11,000 per lane.",
  },
  {
    term: "LOS C",
    category: "Traffic & capacity",
    definition:
      "“Level of Service C,” where traffic still flows comfortably. Its capacities are smaller than LOS E, so V/C ratios are higher. Capacity level on Rankings or Menu → Data switches to it as a what-if; the official rankings use LOS E.",
  },
  {
    term: "Capacity level",
    category: "Traffic & capacity",
    definition:
      "Which ACOG capacity column V/C uses: LOS E – road is full (official) or LOS C – traffic flows comfortably (a personal what-if). Road types with no LOS C value keep their LOS E capacity.",
  },
  {
    term: "Road change",
    category: "Traffic & capacity",
    definition:
      "A segment set to another ACOG road type (for construction or a lane change) with Change road type. Its capacity, V/C and all 24 lists update; it shows a Changed or Construction tag with the original type. Listed on Menu → Data → Road changes. A City admin can make one official for everyone.",
  },
  {
    term: "Combined weighting",
    category: "Rankings",
    definition:
      "How much the V/C rank and the collision rank count in the Combined score: V/C weight × V/C rank + Collisions weight × collision rank, adding to 100%. The official weighting is 50/50; other weights are a personal what-if. The V/C and Collisions lists never change.",
  },
  {
    term: "LOS E",
    category: "Traffic & capacity",
    definition:
      "“Level of Service E,” the point where a road is at its practical limit. ACOG uses it to set capacity.",
  },
  {
    term: "V/C ratio",
    category: "Traffic & capacity",
    definition:
      "Volume ÷ capacity. Under 1.0 = room to spare. 1.0 = at capacity. Over 1.0 = over capacity.",
  },
  {
    term: "Over capacity",
    category: "Traffic & capacity",
    definition:
      "A V/C of 1.0 or more. {overCapacity}",
  },
  {
    term: "Watch line",
    category: "Traffic & capacity",
    definition: `Roads at V/C {watchLine} or higher{watchLineNote} show on the Watch list: close to full and worth tracking each year. Everyone sees ${watchLineLabel}, the team’s suggestion; City admins can set their own, which only changes their view.`,
  },
  {
    term: "Lane check",
    category: "Traffic & capacity",
    definition:
      "Our team checked lanes in Street View or aerial photos where City data was unclear (36 ranked segments).",
  },
  {
    term: "Center turn lane / divided road / one-way",
    category: "Traffic & capacity",
    definition: "Lane types that change a road’s capacity.",
  },
  {
    term: "ACOG",
    category: "Traffic & capacity",
    definition:
      "Association of Central Oklahoma Governments. It runs the traffic count program and sets the capacity table.",
  },
  {
    term: "Fiscal year (FY)",
    category: "Traffic & capacity",
    definition:
      "July to June. FY26 = July 2025 – June 2026. Traffic counts use fiscal years (Traffic counts {countYears}). Crashes use calendar dates instead (Crashes {crashYears}).",
  },

  // Crashes
  {
    term: "Collision / crash",
    category: "Crashes",
    definition:
      "A police-recorded crash report. Crashes {crashYears} (calendar dates, separate from the traffic count years, {countYears}). A crash at an intersection counts for both roads that meet there.",
  },
  {
    term: "From / At",
    category: "Crashes",
    definition:
      "How police describe a crash location. “At” = at an intersection. “From” = a distance and direction from an intersection.",
  },
  {
    term: "Crash placement",
    category: "Crashes",
    definition:
      "Putting each crash on its road segment using the police location. It must be within about 490 feet of the road.",
  },
  {
    term: "Intersection crash",
    category: "Crashes",
    definition: "Counts for both roads that meet there.",
  },
  {
    term: "Removed records",
    category: "Crashes",
    definition:
      "In the City’s FY26 crash file: 272 duplicates, 1,638 parking-lot crashes, and 532 with no usable location were left out before placing crashes on segments.",
  },

  // Roads & wards
  {
    term: "Segment",
    category: "Roads & wards",
    definition:
      "A piece of road about 1 mile long, cut at major intersections. {segments} segments on {roads} roads.",
  },
  {
    term: "Ranked segment",
    category: "Roads & wards",
    definition: "Has a traffic count, so it gets a V/C. {ranked} are ranked.",
  },
  {
    term: "Unranked segment",
    category: "Roads & wards",
    definition: "No traffic count yet ({noCount}), or a collector road ({collectors}).",
  },
  {
    term: "Arterial road",
    category: "Roads & wards",
    definition:
      "A main road that carries through traffic. These are what we rank.",
  },
  {
    term: "Collector road",
    category: "Roads & wards",
    definition: "A smaller road that feeds arterials. Not ranked.",
  },
  {
    term: "Data layers",
    category: "Roads & wards",
    definition:
      "The map’s Layers panel: turn each layer on or off and set its order. The Ward boundaries card has Ward names (the “Ward 1” to “Ward 8” labels) and Ward colors (the shading) switches.",
  },
  {
    term: "Map style",
    category: "Roads & wards",
    definition:
      "The button at the top right of the map: switch between the street map and satellite photos, with or without street names on the photos.",
  },
  {
    term: "Ward",
    category: "Roads & wards",
    definition:
      "One of Norman’s 8 City Council districts. A segment on a ward border counts in both wards.",
  },
  {
    term: "Citywide",
    category: "Roads & wards",
    definition: "All wards together.",
  },

  // Rankings
  {
    term: "V/C rank",
    category: "Rankings",
    definition: "Highest V/C = rank 1.",
  },
  {
    term: "Collision rank",
    category: "Rankings",
    definition: "Most crashes = rank 1.",
  },
  {
    term: "Combined score",
    category: "Rankings",
    definition:
      "V/C rank + collision rank. Lowest score ranks first; only segments with both a traffic count and crashes get one.",
  },
  {
    term: "Combined rank",
    category: "Rankings",
    definition: "The order by combined score.",
  },
  {
    term: "Tie",
    category: "Rankings",
    definition:
      "Equal values share the same rank, and the next rank is skipped (1, 1, 3), as in the Excel tool.",
  },
  {
    term: "24 ranked lists",
    category: "Rankings",
    definition: "8 wards × 3 rankings (V/C, collisions, combined).",
  },
  {
    term: "Yearly Top 20",
    category: "Rankings",
    definition:
      "A sheet in the Excel tool: pick one count year and see its top 20 by V/C, collisions and combined, using only that year’s counts and that fiscal year’s crashes. It doesn’t change the main rankings.",
  },

  // Tools & files
  {
    term: "Cleaning choices",
    category: "Tools & files",
    definition:
      "On the import preview, what the app cleans in a new file (duplicates, parking-lot crashes, street names and more), each with Accept or Keep original. Accept is the default; your file never changes.",
  },
  {
    term: "Excel tool",
    category: "Tools & files",
    definition:
      "The team’s workbook (Norman_Flow_Macro_Enabled.xlsm), another way to rerun the rankings; the app’s Add new data & re-rank takes the City’s count and crash files directly. On Start Here, click 1. Import data files, then 2. Update Rankings to re-rank every road; Restore original rankings puts back the FY26 data that came with the tool. The buttons need Excel on a computer; the web and phones can only view it.",
  },
  {
    term: "Start Here",
    category: "Tools & files",
    definition:
      "The Excel tool’s first sheet: the buttons 1. Import data files, 2. Update Rankings and Restore original rankings, which data is in use and which count years are loaded, the key numbers at a glance and links to every other sheet.",
  },
  {
    term: "Import data files / Update Rankings",
    category: "Tools & files",
    definition:
      "The first two buttons on the Excel tool’s Start Here sheet. Import data files reads all the ACOG FY##.xlsx count files and the police crash workbook; Update Rankings offers to save a backup copy first, then re-ranks every road (about a minute).",
  },
  {
    term: "Ward View",
    category: "Tools & files",
    definition:
      "An Excel tool sheet: pick a ward and a ranking (Combined, V/C or Collisions) from the dropdowns to see that list. Save this list as PDF prints or emails it.",
  },
  {
    term: "Watch List",
    category: "Tools & files",
    definition: `An Excel tool sheet listing ranked roads at or above the watch line (V/C ${watchLineLabel}), highest V/C first.`,
  },
  {
    term: "Citywide Top 20",
    category: "Tools & files",
    definition:
      "An Excel tool sheet with the top 20 citywide by combined score, V/C and collisions, all wards together and each segment once.",
  },
  {
    term: "Combined / V-C / Collision Rankings sheets",
    category: "Tools & files",
    definition:
      "The Excel tool’s full ranking sheets, with every ranked segment in all 8 wards. Norman Flow reads these (with the Segments sheet) when you import the workbook.",
  },
  {
    term: "Help & Glossary (Excel)",
    category: "Tools & files",
    definition:
      "The Excel tool’s help sheet: common questions (new count year, new crash reports, an update that stops) and its own glossary.",
  },
  {
    term: "Raw_FY## / Raw_Collisions",
    category: "Tools & files",
    definition:
      "Hidden sheets in the Excel tool that hold each year’s counts and the crash records. To see them, right-click a sheet tab and choose Unhide.",
  },
  {
    term: "Google Colab",
    category: "Tools & files",
    definition:
      "The steps (a Python notebook) we used to build the rankings, maps and files in this app from the City’s data. It shows how the work was done; the City doesn’t need it. To update rankings each year, add the new files in this app (Add new data & re-rank), or use the Excel tool.",
  },
  {
    term: "Power BI dashboard",
    category: "Tools & files",
    definition: "Charts and maps to explore the rankings by ward.",
  },
  {
    term: "Norman Flow",
    category: "Tools & files",
    definition: "This app, for reading the results anywhere.",
  },
  {
    term: "Saved versions / Restore official rankings",
    category: "Tools & files",
    definition:
      "Save your own versions, or go back to the latest official rankings (the last year an admin finalized, or the FY26 rankings that came with the app).",
  },
  {
    term: "Heat map / hotspot",
    category: "Tools & files",
    definition: "Map views showing where crashes cluster.",
  },
  {
    term: "KMZ / Google My Maps",
    category: "Tools & files",
    definition: "The segment map file for Google Earth.",
  },
  {
    term: "CSV / GeoJSON",
    category: "Tools & files",
    definition: "Data files the app can import.",
  },
];

/**
 * The key a term sorts by: lowercase, no accents, letters and digits only,
 * so "V/C ratio" sorts under V and "24 ranked lists" before A.
 */
export function glossarySortKey(term: string) {
  return term
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** The letter heading a term goes under: A–Z, or "#" for numbers. */
export function glossaryLetter(term: string) {
  const first = glossarySortKey(term).charAt(0);
  return /[a-z]/.test(first) ? first.toUpperCase() : "#";
}

/** Terms in A–Z order (numbers first). Pure; new terms sort themselves. */
export function sortGlossary(entries: GlossaryEntry[]) {
  return [...entries].sort((a, b) => {
    const ka = glossarySortKey(a.term),
      kb = glossarySortKey(b.term);
    const da = /^[0-9]/.test(ka),
      db = /^[0-9]/.test(kb);
    if (da !== db) return da ? -1 : 1;
    return (
      ka.localeCompare(kb, "en", { numeric: true }) ||
      a.term.localeCompare(b.term)
    );
  });
}

/** Sorted terms grouped under their letter headings, in order. */
export function glossaryByLetter(entries: GlossaryEntry[]) {
  const groups: { letter: string; entries: GlossaryEntry[] }[] = [];
  for (const entry of sortGlossary(entries)) {
    const letter = glossaryLetter(entry.term);
    const last = groups[groups.length - 1];
    if (last?.letter === letter) last.entries.push(entry);
    else groups.push({ letter, entries: [entry] });
  }
  return groups;
}

/**
 * Glossary search: every word typed must appear in the term or its
 * definition, ignoring case and accents. Results are in A–Z order. Pure.
 */
export function searchGlossary(
  query: string,
  category?: GlossaryCategory,
  entries = glossary,
) {
  const fold = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  return sortGlossary(
    entries.filter(
      (e) =>
        (!category || e.category === category) &&
        words.every((w) => fold(`${e.term} ${e.definition}`).includes(w)),
    ),
  );
}

/** The numbers in Glossary definitions, counted from the loaded data. */
export type GlossaryNumbers = {
  segments: number;
  roads: number;
  ranked: number;
  noCount: number;
  collectors: number;
  /** "Only Lindsey St · Berry Rd → Jenkins Ave (1.06) is over capacity." */
  overCapacity: string;
  /** "FY19, FY21, FY23, FY25, FY26": the traffic count years. */
  countYears?: string;
  /** "2016–Aug 2026": the crash records' dates. */
  crashYears?: string;
};

/** Fills {segments}, {ranked}, {overCapacity}… in a definition. */
export function fillGlossary(text: string, numbers: GlossaryNumbers | undefined) {
  // The data years always have a value (the bundled ones by default).
  const filled: Partial<GlossaryNumbers> = {
    countYears: countYearsText(),
    crashYears: crashRangeText(),
    ...numbers,
  };
  return text.replace(/\{(\w+)\}/g, (all, key: string) => {
    const value = filled[key as keyof GlossaryNumbers];
    return value === undefined
      ? all
      : typeof value === "number"
        ? value.toLocaleString("en-US")
        : value;
  });
}

const smallWords = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "per", "the", "to", "vs"]);
/**
 * A term as its Glossary heading, in Title Case ("V/C ratio" → "V/C Ratio",
 * "Map style" → "Map Style"). Words in parentheses (units like "vpd") and
 * words that already have capitals or digits stay as they are. Display only:
 * search, links and the chatbot use `term`.
 */
export function glossaryTitle(term: string) {
  let inParens = 0;
  return term
    .split(/(\s+|\/|-)/)
    .map((word, i) => {
      if (word.includes("(")) inParens++;
      const keep = inParens > 0 || /[A-Z0-9_#&]/.test(word) || !/^[a-z]/.test(word);
      if (word.includes(")")) inParens--;
      if (keep) return word;
      if (i > 0 && smallWords.has(word)) return word;
      return word[0].toUpperCase() + word.slice(1);
    })
    .join("");
}
