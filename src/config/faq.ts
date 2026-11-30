import { officialCapacities } from "../analysis/capacity";
import { crashCleaning } from "./crashCleaning";
import { excelToolAbout, excelToolDetails, excelToolNotice } from "./excelTool";
import logoKnowledge from "./logoKnowledge.json";
import { watchLineLabel, watchLineRecommendation } from "./watchLine";

// Offline answers for the Chatbot. Order matters: the first matching entry answers, so specific
// questions sit above broad ones (e.g. "V/C of 1.0" before "How is V/C calculated?").
export type FaqTopic = "Rankings" | "Data" | "Map" | "Using the app";
export type Faq = {
  question: string;
  topic: FaqTopic;
  keywords: RegExp;
  answer: string;
  source?: string;
};
export const faqTopics: FaqTopic[] = [
  "Rankings",
  "Data",
  "Map",
  "Using the app",
];
export const logoFaq = {
  question: "Why a pegasus?",
  topic: "Using the app",
  keywords:
    /\b(?:logo|pegasus|winged horse|sooner schooner|boomer and sooner|wheat(?: stalk)?|(?:your|the|its) wings)\b/i,
  answer: logoKnowledge.shortAnswer,
  detailedAnswer: logoKnowledge.detailedAnswer,
} satisfies Faq & { detailedAnswer: string };

export const faqs: Faq[] = [
  {
    question: "How do I hide the ward names or colors on the map?",
    topic: "Map",
    keywords:
      /\bward (names?|labels?|colou?rs?|shading)\b|(hide|turn off|remove).*\bward|\bward.*\b(hide|turn off)/i,
    answer:
      "On the map, open Data layers. The Ward boundaries card has two switches: Ward names turns the “Ward 1” to “Ward 8” labels on or off, and Ward colors turns the shading on or off. Boundaries, roads and filters stay as they are, and a tapped road still shows its ward. Your choice is saved on this device, and in your account when you’re signed in. Labels also shrink or hide when you zoom far out.",
  },
  {
    question: "What does a V/C of 1.0 mean?",
    topic: "Rankings",
    keywords: /(v\/?c|ratio).*(1(\.0)?|one|over|above|mean)|over capacity/i,
    answer:
      "V/C compares traffic with what the road is designed to carry. 1.0 means the highest recorded daily volume equals the road’s LOS E capacity; anything at or above 1.0 is over capacity. Lower values mean more spare capacity.",
  },
  {
    question: "How is the combined score calculated?",
    topic: "Rankings",
    keywords: /combined|score/i,
    answer:
      "Combined score = V/C rank + collision rank, both within the same ward. For example, 2nd in collisions and 4th in V/C gives a score of 6. The lowest score ranks first. Only segments with both a V/C and at least one collision are in the combined list.",
  },
  {
    question: "Can I use the Excel tool on a phone?",
    topic: "Using the app",
    keywords:
      /(?:excel|xlsm|macro|workbook|update rankings).*(?:phone|iphone|ipad|tablet|android|mobile|on the web|excel online|browser)|(?:phone|iphone|ipad|tablet|android|mobile).*(?:excel|xlsm|macro|workbook)/i,
    answer: `${excelToolNotice.text} You can still download it on a phone and open it later on a computer, or copy the link from Menu → Excel tool and open it there. After clicking Update Rankings and saving, choose the workbook in Add new data & re-rank on any device.`,
  },
  {
    question: "Where is the Excel tool?",
    topic: "Using the app",
    keywords:
      /\b(?:excel tool|xlsm|macro(?:-enabled)? workbook|excel workbook|start here sheet|ward view|citywide top 20)\b|\btake me to (?:the )?excel\b/i,
    answer: `Open Menu → Resources → Excel tool to download it (${excelToolDetails()}) or view it on the web. ${excelToolAbout} To update: on Start Here, click 1. Import data files, then 2. Update Rankings, save, and choose the workbook in Add new data & re-rank. ${excelToolNotice.text}`,
  },
  {
    question: "How are ties ranked?",
    topic: "Rankings",
    keywords: /\btie|tied|same rank|equal/i,
    answer:
      "Ties share the best rank, like our Excel tool: two segments tied for 1st are both #1 and the next is #3 (1, 1, 3). In the combined list, a tie is listed with the higher V/C first.",
  },
  {
    question: "What is the watch line?",
    topic: "Rankings",
    keywords: /watch ?line|(?:^|[^\d.])0?\.90?(?!\d)/i,
    answer: `The watch line is V/C ${watchLineLabel}. Segments at or above it are close to or over capacity. We suggest the City track which segments cross it each year, after new counts come in. Ask “Which segments are at or above the watch line?” to see them in the loaded data.`,
  },
  {
    question: "Why does one segment rank above another?",
    topic: "Rankings",
    keywords:
      /rank(s|ed)? (above|below|higher|lower|ahead)|why is .* (above|ahead|higher)/i,
    answer:
      "Each segment’s combined score is its V/C rank plus its collision rank in that ward; the lower score ranks higher. Ask about two segments by name, for example “Why does Robinson St segment 5 rank above Lindsey St segment 3 in Ward 4?”, and I’ll show both ranks and scores side by side.",
  },
  {
    question: "Why is a road in two wards’ lists?",
    topic: "Rankings",
    keywords:
      /two wards|both wards|boundary|more than one ward|multiple wards/i,
    answer:
      "City rule: a segment that touches two wards is ranked in both. Each ward ranks its own segments, so the same road can have a different rank in each list. The All view ranks every unique segment citywide.",
  },
  {
    question: "Why are only some segments ranked?",
    topic: "Rankings",
    keywords:
      /only some|not ranked|unranked|why.*segments.*ranked|missing.*rank|left out/i,
    answer:
      "A segment needs a usable traffic count to get a V/C. Segments with no usable count, and collector roads the City asked to leave out, stay on the map but don’t enter the rankings.",
  },
  {
    question: "How is V/C calculated?",
    topic: "Rankings",
    keywords: /v\/?c|capacity|capacities|ratio|los e/i,
    answer: `V/C is the highest recorded two-way daily traffic volume divided by the road’s LOS E capacity. Capacity comes from the ACOG table, using the segment’s lane count (from City street data or a team aerial check) and facility type. For example, the guidelines list ${officialCapacities["2-lane arterial"].e.toLocaleString("en-US")} vehicles per day for a 2-lane arterial and ${officialCapacities["4-lane arterial, divided"].e.toLocaleString("en-US")} for a 4-lane divided arterial.`,
    source: "ACOG roadway capacity guidelines",
  },
  {
    question: "Why do crashes happen on a road?",
    topic: "Data",
    keywords:
      /\b(why|cause[sd]?|causing|reason|because|due to)\b.*\b(crash|collision|accident)|\b(crash|collision|accident)e?s?\b.*\b(cause[sd]?|reason|why|speed|speeding|drunk|alcohol|distract|weather|behavior|behaviour)\b/i,
    answer:
      "The City asked us not to analyze or guess the cause of crashes, so the app never says why they happen. It shows where and how many crashes were recorded: by segment, ward and year, and at an intersection or along the road (Menu → Crash data). Menu → Crash reasons lists the cause codes police recorded on the reports, exactly as recorded. They describe what was reported, not why a road ranks where it does, and they are not a safety or engineering finding.",
  },
  {
    question: "How severe were the crashes?",
    topic: "Data",
    keywords: /sever|fatal|injur|death|died|killed|serious|minor crash/i,
    answer:
      "The app doesn’t analyze crash severity, as the City asked. Every crash counts the same in the collision totals and rankings.",
  },
  {
    question: "What data is missing?",
    topic: "Data",
    keywords:
      /missing|gap|limit|weak|uncounted|no count|strength|how (good|reliable)/i,
    answer: `The biggest gaps: {noCountSegments} have no usable traffic count, so they can’t be ranked; ${crashCleaning.noUsableLocation.toLocaleString("en-US")} crash records had no usable location; and the City records traffic counts as text (for example “NB 2,009vpd - 55mph / SB 1,889vpd”), which has to be read carefully. Strengths: 24 ranked lists (3 lists in each of 8 wards), a repeatable tool, and lane counts checked by the team. See Menu → What’s strong / what’s missing.`,
  },
  {
    question: "Which traffic count is used?",
    topic: "Data",
    keywords:
      /which (traffic )?count|highest (count|volume)|traffic count|volume/i,
    answer:
      "Each segment uses its highest two-way count across all years (City rule: 18,000 in 2019 and 20,000 in 2025 → 20,000). Collector-class counts are left out. Adding a new year of counts keeps the old years and picks the highest again.",
  },
  {
    question: "Which years of crashes are included?",
    topic: "Data",
    keywords:
      /which years|years? of (crash|collision)|2016|2026|how (old|recent)|date range/i,
    answer: `Police crash records from ${crashCleaning.dateRange} (the last year is partial). Duplicates, parking-lot crashes and crashes with no usable location are removed first. An intersection crash counts for both roads that meet there.`,
  },
  {
    question: "Where does the data come from?",
    topic: "Data",
    keywords:
      /where.*(data|come from)|source|city data|files? (are|is) (included|bundled)/i,
    answer:
      "City traffic counts (FY19 to FY26, collected by ACOG), City police crash records (2016 to 2026), the ACOG capacity table, City street centerlines with lanes, City Council ward boundaries and the team’s aerial and Street View lane checks. Menu → Sources lists each one. The app ships with our 2026 results from the team’s Excel tool.",
  },
  {
    question: "Is my data sent anywhere?",
    topic: "Data",
    keywords:
      /privacy|private|sent|upload.*(server|cloud)|online|internet|offline|secure/i,
    answer:
      "Your files and results are saved only on this device or browser. When the AI chatbot (Beta) is available, your question and a summary of the loaded rankings are sent to the team’s server, which asks Google Gemini for an answer; the City data contains no personal information, and the API key never leaves that server. If the AI is unavailable, answers come from the app itself, offline. Export to Excel to keep a copy.",
  },
  {
    question: "What are the numbered map markers?",
    topic: "Map",
    keywords: /marker|numbered|pin|badge/i,
    answer:
      "With the Crash hotspots layer on, the numbered markers show the 10 segments with the most crashes citywide (1 = most). When a ward is focused under Ward boundaries, numbered badges mark that ward’s top 5 for the topmost ranking layer.",
  },
  {
    question: "How does the crash heat map work?",
    topic: "Map",
    keywords: /heat ?map|density|hotspot|crash locations?/i,
    answer:
      "Open Data layers on the map and turn on Crash hotspots. Each recorded crash counts equally, and nearby crashes within about 200 metres add up into hotspots shown from yellow to dark red. Turn on Crash locations in its options to see the individual points. The heat map is for display only; it doesn’t change any collision totals or rankings.",
  },
  {
    question: "Why are some roads gray?",
    topic: "Map",
    keywords: /gr[ae]y|faded|no color|uncomputed/i,
    answer:
      "Gray roads have no computed value: either there is no usable traffic count, or it is a collector road the City left out of the rankings. They stay on the map for reference.",
  },
  logoFaq,
  {
    question: "How do I add a file?",
    topic: "Using the app",
    keywords: /add|upload|import|new file|replace/i,
    answer:
      "Open the Norman Flow Excel tool, add the new data and click Update Rankings, then save it. In the app, tap “Add new data & re-rank” in Menu and choose that Excel file (or the norman_flow_rankings.csv the Colab notebook downloads), plus new segment, ward or crash-point files if they changed. The app checks the file, shows a preview, and updates every screen when you confirm. You can undo the last run, or restore the original rankings, from Menu.",
  },
  {
    question: "How do I update the data next year?",
    topic: "Using the app",
    keywords: /update|next year|refresh|rerun|re-run|new year/i,
    answer:
      "Don’t edit the base data. Add the new traffic and crash data to the team’s Excel tool, click Update Rankings, save, and import that Excel file (or the Colab notebook’s norman_flow_rankings.csv). Add new norman_segments.geojson and norman_wards.geojson files only if the segments or wards changed. The app checks every ward rank against the file before anything changes, and keeps the previous run so you can undo.",
  },
  {
    question: "How do I export the rankings?",
    topic: "Using the app",
    keywords: /export|excel|xlsx|download|spreadsheet/i,
    answer:
      "On Rankings, tap the download button. Export one ward, all 8 wards or the citywide list. The workbook has one sheet per ward (combined, V/C and collision lists side by side) plus All segments, Unmatched and Run info sheets. Macros are not included.",
  },
  {
    question: "Which file types work?",
    topic: "Using the app",
    keywords: /file type|format|csv|kmz|kml|geojson/i,
    answer:
      "To update our results, use the CSV from the Norman Flow Excel tool, optionally with the segments, wards and crash-points GeoJSON files. A crash spreadsheet with Lat/Lon columns can refresh the hotspot map only. Raw traffic and collision spreadsheets and KML/KMZ road files work only under Advanced (calculate in app), and those results can differ from our Excel tool. Rankings export to XLSX.",
  },
  {
    question: "Why 1-mile segments?",
    topic: "Using the app",
    keywords: /mile|segment length|short/i,
    answer:
      "The City asked for segments of about one mile so each one has its own traffic count, crash count and ward. Each road is cut only at real intersections with major roads, and where the number of lanes changes, choosing the cuts closest to one mile; most segments are 0.97–1.03 miles. Collision rankings use raw counts, not counts per mile.",
  },
  {
    question: "Where are the tool tutorial videos?",
    topic: "Using the app",
    keywords: /video|tutorial|power ?bi|watch/i,
    answer:
      "Open Menu → Reusable tools videos (or Watch the tool tutorials on the import screen). There’s a walkthrough video for the Google Colab notebook, and a Power BI version is in development. For the Excel tool, open Menu → Resources → Excel tool; the workbook’s Help & Glossary sheet answers common questions.",
  },
  {
    question: "Does the app recommend projects?",
    topic: "Using the app",
    keywords:
      /recommend|suggest|fix|cost|project|should (we|the city)|budget|fund|prefer|build|construct|widen|repair|improve/i,
    answer: `No. Norman Flow ranks and explains; it never recommends road projects, construction or fixes, and doesn’t say which road to fund. Those decisions belong to the City. Our only recommendations: review the top-ranked segments first, re-count traffic where it matters (including roads with no count), ${watchLineRecommendation.replace("Track", "track")}, and improve data quality at the source.`,
  },
];
