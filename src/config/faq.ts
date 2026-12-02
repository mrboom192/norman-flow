import { officialCapacities } from "../analysis/capacity";
import { crashCleaning } from "./crashCleaning";
import { excelToolAbout, excelToolDetails, excelToolNotice } from "./excelTool";
import logoKnowledge from "./logoKnowledge.json";
import { timeline } from "./aboutPages";
import { privacyFull } from "./privacy";
import { overCapacityLabel, watchLineRecommendation } from "./watchLine";

// Offline answers for the Chatbot. Order matters: the first matching entry answers, so specific
// questions sit above broad ones (e.g. "V/C of 1.0" before "How is V/C calculated?").
export type FaqTopic = "Rankings" | "Data" | "Map" | "Using the app";
export type Faq = {
  question: string;
  topic: FaqTopic;
  keywords: RegExp;
  answer: string;
  source?: string;
  /** About an admin-only page (Update data, the Excel tool, Colab, the Timeline). */
  adminOnly?: boolean;
  /** The answer everyone except City admins gets instead. */
  citizenOnly?: boolean;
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
    question: "Can you see my password?",
    topic: "Using the app",
    keywords:
      /\b(?:see|read|know|store|keep|look at|access)\b[^?]*\bpassword|\bpassword\b[^?]*\b(?:private|safe|secure|stored|visible|seen)\b|\bwhat (?:can|do) you see\b[^?]*\baccount/i,
    answer: privacyFull,
  },
  {
    question: "How do I send feedback to the City?",
    topic: "Using the app",
    keywords:
      /\bfeedback\b|\binbox\b|\bpothole\b|\breport (?:a |an )?(?:problem|issue|pothole)|\bwhat (?:did )?(?:people|citizens|residents) (?:report|say|send)/i,
    answer:
      "Use Menu → Send feedback to the City, or Report something about this road on any road page. Add a message, and if you like a road or location, up to 3 photos and your name and email for a reply. You can edit it for 20 minutes after sending (Menu → My reports). It’s not for emergencies: for danger on the road, call 911, and use the City of Norman’s service request system for official requests. I can’t see the messages people send, so I can’t tell you what anyone reported.",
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
    // For everyone but City admins: the update tools aren't theirs to use.
    question: "Can I update the data?",
    citizenOnly: true,
    topic: "Using the app",
    keywords:
      /\b(?:excel tool|xlsm|macro|workbook|google colab|colab|notebook|update (?:the )?(?:data|rankings)|upload|add (?:a |new )?(?:file|data)|import|re-?rank|restore original|saved versions?|timeline|lessons learned|raw (?:data )?files?|diagnostics|lane checks?)\b/i,
    answer:
      "Updating the data is done by City of Norman staff with an admin account, so those tools aren’t shown here. The rankings you see use the City’s data through FY26. Menu → Data → Sources explains where every number comes from.",
  },
  {
    question: "Can I use the Excel tool on a phone?",
    adminOnly: true,
    topic: "Using the app",
    keywords:
      /(?:excel|xlsm|macro|workbook|update rankings).*(?:phone|iphone|ipad|tablet|android|mobile|on the web|excel online|browser)|(?:phone|iphone|ipad|tablet|android|mobile).*(?:excel|xlsm|macro|workbook)/i,
    answer: `${excelToolNotice.text} You can still download it on a phone and open it later on a computer, or copy the link from Menu → Excel tool and open it there. If you do use it, choose the saved workbook in Add new data & re-rank on any device.`,
  },
  {
    question: "Where is the Excel tool?",
    adminOnly: true,
    topic: "Using the app",
    keywords:
      /\b(?:excel tool|xlsm|macro(?:-enabled)? workbook|excel workbook|start here sheet|ward view|citywide top 20)\b|\btake me to (?:the )?excel\b/i,
    answer: `Open Menu → Update data → Excel tool to download it (${excelToolDetails()}) or view it on the web. ${excelToolAbout} It’s one way to rerun the rankings, not a required step: Add new data & re-rank takes the City’s new count and crash files directly. To use the tool: on Start Here, click 1. Import data files, then 2. Update Rankings, save, and choose the workbook in Add new data & re-rank. ${excelToolNotice.text}`,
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
    keywords: /watch ?line|(?:^|[^\d.])0?\.80?(?!\d)/i,
    answer: `The watch line is V/C {watchLine}{watchLineNote}. Segments at or above it are close to or over capacity. We suggest the City track which segments cross it each year, after new counts come in. Ask “Which segments are at or above the watch line?” to see them in the loaded data.`,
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
      /only some|not ranked|n[’']?t ranked|unranked|why.*(?:segments|roads).*ranked|missing.*rank|left out/i,
    answer:
      "A segment needs a usable traffic count to get a V/C. Right now {noCountSegments} have no usable count yet, and {collectorSegments} are collector roads the City asked to leave out. They stay on the map but don’t enter the rankings. The combined list also needs at least one placed crash.",
  },
  {
    question: "What is LOS E?",
    topic: "Rankings",
    keywords: /\blos\s*e\b|level of service/i,
    answer: `LOS E (level of service E) is the most daily traffic a road can carry before it turns stop-and-go. The ACOG guidelines give a LOS E capacity for each road type, for example ${officialCapacities["2-lane arterial"].e.toLocaleString("en-US")} vehicles per day for a 2-lane arterial. V/C divides a segment’s highest traffic count by its LOS E capacity, so V/C ${overCapacityLabel} means the road carries as much as that capacity.`,
    source: "ACOG roadway capacity guidelines",
  },
  {
    question: "How does a divided road change capacity?",
    topic: "Rankings",
    keywords: /\b(?:un)?divided\b|median/i,
    answer: `A divided road (with a median) carries more than an undivided one with the same lanes. LOS E capacities from the ACOG table: 4-lane undivided ${officialCapacities["4-lane arterial, undivided"].e.toLocaleString("en-US")}, 4-lane divided ${officialCapacities["4-lane arterial, divided"].e.toLocaleString("en-US")}, 6-lane undivided ${officialCapacities["6-lane arterial, undivided"].e.toLocaleString("en-US")} and 6-lane divided ${officialCapacities["6-lane arterial, divided"].e.toLocaleString("en-US")} vehicles per day. When the data doesn’t say whether a 4- or 6-lane road is divided, the undivided (lower) capacity is used and the segment is flagged.`,
    source: "ACOG roadway capacity guidelines",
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
      // Not "why is the last crash year partial?" (that's about the dates).
      /^(?!.*\b(?:partial|incomplete)\b).*(?:\b(why|cause[sd]?|causing|reason|because|due to)\b.*\b(crash|collision|accident)|\b(crash|collision|accident)e?s?\b.*\b(cause[sd]?|reason|why|speed|speeding|drunk|alcohol|distract|weather|behavior|behaviour)\b)/i,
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
    answer: `The biggest gaps: {noCountSegments} have no usable traffic count, so they can’t be ranked; some crash records had no usable location; and the City records traffic counts as text (for example “NB 2,009vpd - 55mph / SB 1,889vpd”), which has to be read carefully. Strengths: 24 ranked lists (3 lists in each of 8 wards), a repeatable tool, and lane counts checked by the team. See Menu → What’s strong / what’s missing.`,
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
    question: "What is a collector road?",
    topic: "Data",
    keywords: /collector/i,
    answer:
      "Collector roads are the smaller streets that carry traffic from neighborhoods to the main (arterial) roads. City rule: they’re left out of the rankings, so their {collectorSegments} stay on the map (gray on the Data gaps layer) but aren’t ranked, and collector-class traffic counts aren’t used.",
  },
  {
    question: "How were the crash records cleaned?",
    topic: "Data",
    keywords:
      /23,?595|17,?981|21,?153|duplicate|parking[- ]lot|crash(?:es)?.*(?:clean|removed|dropped|funnel)|how many crash(?:es)? (?:were )?(?:removed|left out|dropped)/i,
    answer:
      "The City’s police crash records were cleaned in steps: duplicate records removed, parking-lot (private property) crashes removed, and crashes with no usable location removed. Each remaining crash was then placed on its road segment when it was on one of the study roads; the rest were on streets outside the study. Menu → Crashes → Crash data shows the counts for the data loaded now.",
    source: crashCleaning.source,
  },
  {
    question: "How were crashes placed on road segments?",
    topic: "Data",
    keywords:
      /(?:crash|collision|accident)e?s?\b.*\b(?:placed|assigned|matched|put on|counted on|end up)|\b(?:plac|assign|match)\w*\b.*\b(?:crash|collision|accident)/i,
    answer:
      "Each police report names the street and a cross street. A crash coded “at” an intersection counts for both roads that meet there. A crash coded some distance “from” an intersection is moved that far along its own street and placed on the segment it lands in. Duplicates, parking-lot crashes and crashes with no usable location are left out first. Menu → Crashes → Crash data shows them by segment, ward and year.",
  },
  {
    question: "Why is the last crash year partial?",
    topic: "Data",
    keywords: /partial|incomplete year|why.*2026|2026.*(?:fewer|lower|less|only)/i,
    answer:
      "The crash records loaded now run {crashDates}, so {lastCrashYear} only covers part of the year and has fewer crashes than a full year. Charts mark it as partial. Rankings use every year together, so the partial year doesn’t change how they’re calculated.",
  },
  {
    question: "Which years of crashes are included?",
    topic: "Data",
    keywords:
      /which years|years? of (crash|collision)|2016|2026|how (old|recent)|date range/i,
    answer:
      "Police crash records {crashDates} (the last year is partial). Duplicates, parking-lot crashes and crashes with no usable location are removed first. An intersection crash counts for both roads that meet there.",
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
      "Open Data layers on the map and turn on Crash hotspots. Each recorded crash counts equally, and nearby crashes within about 650 feet add up into hotspots shown from yellow to dark red. Turn on Crash locations in its options to see the individual points. The heat map is for display only; it doesn’t change any collision totals or rankings.",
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
    adminOnly: true,
    topic: "Using the app",
    keywords: /add|upload|import|new file|replace/i,
    answer:
      "Tap “Add new data & re-rank” in Menu → Update data and choose a new year of traffic counts, a police crash export, or both, with any file name. The app matches them to each road segment, shows a preview of what matched and which ranks change in each ward, and re-ranks all 8 wards when you confirm. It also accepts the Norman Flow Excel tool, Colab’s norman_flow_rankings.csv, and road, ward or crash map files. You can undo the last run, or restore the original rankings, from Menu.",
  },
  {
    question: "How do I update the data next year?",
    adminOnly: true,
    topic: "Using the app",
    keywords: /update|next year|refresh|rerun|re-run|new year/i,
    answer:
      "When a new year of traffic counts or crash reports comes in, add the files in Menu → Update data → Add new data & re-rank. The app reads them (any file name), matches them to each road segment and re-ranks every ward, with a preview before anything changes. Don’t edit the base data. The Excel tool and the Colab notebook are other ways to rerun the rankings; their results files work here too. Add new norman_segments.geojson and norman_wards.geojson files only if the segments or wards changed. The app keeps the previous run so you can undo.",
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
    adminOnly: true,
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
    question: "Where is the watch list?",
    topic: "Using the app",
    keywords: /watch\s*list/i,
    answer: `Menu → Findings → Watch list. It lists every ranked segment at V/C {watchLine} or higher (the watch line), with the ones over capacity (V/C ${overCapacityLabel} or higher) first. Tap a road to open it in Rankings. Home’s “Watch list” card opens it too.`,
  },
  {
    question: "What’s the project timeline?",
    adminOnly: true,
    topic: "Using the app",
    keywords: /timeline|when did (?:you|the team|we)|when was|how long did|schedule/i,
    answer: `${timeline.map((t) => `${t.date}: ${t.title}.`).join(" ")} Menu → About → Timeline has the details.`,
  },
  {
    question: "Is there a video walkthrough?",
    adminOnly: true,
    topic: "Using the app",
    keywords: /video|walkthrough|tutorial|\bwatch\b(?!\s*(?:list|line))/i,
    answer:
      "Yes: the Excel walkthrough plays in Menu → Update data → Excel tool, and on Downloads. It shows importing the data files and updating the rankings. The guided tours (the Tours tile in Menu) walk through the app itself.",
  },
  {
    question: "Does the app recommend projects?",
    topic: "Using the app",
    keywords:
      /recommend|suggest|fix|cost|project|should (we|the city)|budget|fund|prefer|build|construct|widen|repair|improve/i,
    answer: `No. Norman Flow ranks and explains; it never recommends road projects, construction or fixes, and doesn’t say which road to fund. Those decisions belong to the City, which asked for ranked lists, not recommendations. Our only notes are about the data: review the top of each ward’s list first, re-count traffic where it matters (including roads with no count), ${watchLineRecommendation.replace("Track", "track")}, and improve data quality at the source.`,
  },
];

/** The FAQ for this person: admin-only answers only for City admins. */
export const faqsFor = (admin: boolean) =>
  faqs.filter((f) => (admin ? !f.citizenOnly : !f.adminOnly));
