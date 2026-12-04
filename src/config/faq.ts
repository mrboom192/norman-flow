import { officialCapacities } from "../analysis/capacity";
import { cleaningAnswer, keepAnswer } from "./cleaningHelp";
import { crashCleaning } from "./crashCleaning";
import { excelToolAbout, excelToolDetails, excelToolNotice } from "./excelTool";
import logoKnowledge from "./logoKnowledge.json";
import { timeline } from "./aboutPages";
import { privacyFull } from "./privacy";
import { aiUseAnswer, aiUseQuestion, teamAnswer, teamQuestion } from "./teamKnowledge";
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
  /**
   * Still answered when asked, but never offered as a suggested question
   * (the chat's starter chips, the Questions sheet, Menu → Chatbot tips).
   */
  hidden?: boolean;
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

/** "Who made this app?": checked before the logo answer. */
export const teamFaq = {
  question: "Who made Norman Flow?",
  topic: "Using the app",
  keywords: teamQuestion,
  answer: teamAnswer,
} satisfies Faq;

/** "Was AI used to make this app?": checked before the team answer. */
export const aiUseFaq = {
  question: "Was AI used to make this app?",
  topic: "Using the app",
  keywords: aiUseQuestion,
  answer: aiUseAnswer,
  hidden: true,
} satisfies Faq;

export const faqs: Faq[] = [
  aiUseFaq,
  teamFaq,
  {
    question: "Can I keep a duplicate?",
    adminOnly: true,
    topic: "Using the app",
    keywords:
      /\bkeep (?:a |the |this |that )?(?:duplicates?|originals?|parking[- ]lot|street names?)\b|\bkeep original\b|\bkeep all original\b|\baccept all\b|\b(?:undo|reverse|skip) (?:the |a )?clean(?:ing|ed)?\b|\bclean(?:ing)? choices?\b/i,
    answer: keepAnswer,
  },
  {
    question: "What did the import clean?",
    adminOnly: true,
    topic: "Using the app",
    keywords:
      /\b(?:what|which)\b[^?]*\bclean(?:ed|s|ing)?\b|\bclean(?:ing)? report\b|\bwhat the import cleaned\b|\bwhat (?:did|does) (?:the |an )?import (?:change|remove|drop|leave out)\b/i,
    answer: cleaningAnswer,
  },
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
    hidden: true,
    keywords:
      /\b(?:see|read|know|store|keep|look at|access)\b[^?]*\bpassword|\bpassword\b[^?]*\b(?:private|safe|secure|stored|visible|seen)\b|\bwhat (?:can|do) you see\b[^?]*\baccount/i,
    answer: privacyFull,
  },
  {
    question: "What is Norman Flow for, and who uses it?",
    topic: "Using the app",
    keywords:
      /\bwhat (?:does|is) (?:this|the) app\b|\bwhat is norman flow\b|\bwhat(?:['’]s| is) (?:this|the|norman flow)(?: app)? for\b|\bwho (?:uses|is (?:this|the|norman flow)(?: app)? for|should use|can use)\b|\bpurpose of (?:this|the) app\b|\bwhy (?:was|did you make) (?:this|the) app\b/i,
    answer: `Norman Flow turns the City of Norman’s traffic counts, police-recorded crashes and road segments into ranked lists of road segments for each of the 8 wards: by traffic load (V/C), by collisions, and combined. City staff and council members use it to see which segments rank highest in each ward, residents can explore their roads and send feedback, and City admins update the data and read the feedback inbox. It ranks and explains; it doesn’t recommend projects. ${teamAnswer.split(". ")[0]}.`,
  },
  {
    question: "Does deleting a message in the Inbox delete it for everyone?",
    topic: "Using the app",
    keywords:
      /\b(?:delete|deleting|deleted|archive|archived|star|starred|mark(?:ed)? (?:as )?read|unread|note)\b[^?]*\b(?:inbox|message|messages|report|reports|other admins?|everyone)\b|\b(?:other admins?|another admin|every admin|all admins)\b[^?]*\b(?:inbox|see|message|messages)\b|\brecently deleted\b|\bempty deleted\b|\bdelete (?:messages )?before\b/i,
    answer:
      "No. Every admin sees every message, including admins added later. Read, archive, star, notes and delete are just for you: deleting moves a message to your Deleted view for 30 days (Restore brings it back, and Undo appears for 5 seconds), and the other admins keep it. The Inbox menu (⋯) can delete messages before a date from your inbox, or empty Deleted. Select lets you change several messages at once. City admins only.",
  },
  {
    question: "How do I email, share or export a report from the Inbox?",
    topic: "Using the app",
    keywords:
      /\b(?:email|e-mail|share|send|export|pdf|csv|forward|pass)\b[^?]*\b(?:report|reports|inbox|feedback (?:message|report)s?)\b[^?]*\b(?:inbox|admin|staff|along|someone|colleague)|\binbox\b[^?]*\b(?:email|share|export|pdf|csv|forward|pass (?:it )?along)\b|\bpass (?:a |the )?reports? along\b/i,
    answer:
      "City admins only. Every admin sees every message; read, archive, star, notes and delete are just for you. Open Menu → Inbox, then a report, and use Pass it along: Email opens your own email app with the report filled in (you pick who gets it), Share opens the phone’s share sheet (Copy as text on a computer), Download PDF makes one page per report with its photos, and Export CSV makes a spreadsheet. In the Inbox list, tap Select to do this for several reports; Export CSV with nothing selected takes every report in the filter. The sender’s name and email are left out unless you tick “Include sender’s contact info”, and photo links expire in 7 days.",
  },
  {
    question: "Can admins switch everyone back to the original rankings?",
    topic: "Using the app",
    keywords:
      /\b(?:revert|roll ?back|switch (?:everyone )?back|undo (?:the )?(?:finali[sz]e|publish)|go back to (?:the )?(?:original|fy26|earlier|previous)|earlier version|previous version|official versions?)\b/i,
    answer:
      "Yes, City admins can, at the bottom of the Account page under Official versions: pick a year in the Official year selector (FY26 original, FY27, FY28…) and tap Make … official for everyone. It warns as much as Finalize data: who is official now and what you’re switching to, a summary of what changes for everyone, a note that every phone, installed app, the website and /landing switch within a few minutes, then you type REVERT (going back to an older year) or CONFIRM (going forward to a newer one). The year picked becomes the official base, so Restore official rankings goes back to it. Nothing is deleted, so any year can be made official again later. Everyone sees “Rankings updated to: …”. Every finalize or switch needs a short reason (e.g. “FY27 counts checked” or “Reverting a mistake”), shown in Official versions, and after any change no admin can finalize or switch again for 10 minutes (checked on the server; the app says who changed it, when, and how many minutes are left).",
  },
  {
    question: "What can City admins do?",
    topic: "Using the app",
    keywords:
      /\badmins?\b|\badministrators?\b|\badmin (?:account|tools?)\b|\bcity staff (?:accounts?|tools?)\b/i,
    answer:
      "City of Norman admins sign in with an admin account and get a few extra tools: Update data (add new traffic counts or crash files and re-rank, saved versions, Restore official rankings, the Excel tool and Colab), the Inbox (every admin sees every message; read, archive, star, a private note and delete are just for you; select messages to change them together, and pass reports along by email, share, PDF or CSV), their own watch line (Settings → Admin; only changes their own view, everyone else sees 0.80) and Finalize data on the Account page (publish their data as the official rankings for everyone, after three confirmations, or pick any finalized year in Official versions to make it the official base for everyone, with the same warnings and REVERT or CONFIRM typed). Admins can’t edit rankings by hand or delete feedback. Everyone else doesn’t see these tools.",
  },
  {
    question: "How do I send feedback to the City?",
    topic: "Using the app",
    keywords:
      /\bfeedback\b|\binbox\b|\bpothole\b|\bmy reports?\b|\bedit (?:my |a )?report\b|\breport (?:a |an )?(?:problem|issue|pothole)|\bwhat (?:did )?(?:people|citizens|residents) (?:report|say|send)/i,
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
    question: "What does the Combined weighting do?",
    topic: "Rankings",
    keywords: /weight(?:ing|s)?\b|50\s*\/\s*50|70\s*\/\s*30|30\s*\/\s*70/i,
    answer:
      "The Combined score is V/C weight × V/C rank + Collisions weight × collision rank, and the weights add to 100%. The official weighting is 50/50, which is the plain sum of the two ranks. Change it with the slider above the Combined list on Rankings or in Menu → Data; lowest score still ranks first. Other weights are a personal what-if, not the official rankings. The V/C and Collisions lists never change, and Finalize data always uses 50/50.",
  },
  {
    question: "How is the combined score calculated?",
    topic: "Rankings",
    keywords: /combined|score/i,
    answer:
      "Combined score = V/C rank + collision rank, both within the same ward. For example, 2nd in collisions and 4th in V/C gives a score of 6. The lowest score ranks first. Only segments with both a V/C and at least one collision are in the combined list.",
  },
  {
    question: "What is the landing page?",
    topic: "Using the app",
    keywords:
      /\blanding\b|\/landing|\bsimple(?:r)? (?:view|page|version)\b|\b24 (?:ward )?lists\b|\bqr code\b/i,
    answer:
      "normanflow.netlify.app/landing is a simple one-page view of the City’s 24 ranked lists (Wards 1–8, each by traffic volume (V/C), collisions and combined), for anyone who wants the lists without the full app. You can show the top 3, 5, 10 or 20, try your own numbers or upload new data there without saving anything, print a ward, and download Excel or CSV. A QR code at /qr opens it. It uses the same rankings as the app.",
  },
  {
    question: "What is the Power BI dashboard?",
    topic: "Data",
    keywords: /\bpower ?bi\b|\bdashboard\b/i,
    answer:
      "The team built a Power BI dashboard with charts and maps to explore the rankings by ward. It uses the same data as this app, and its year-by-year export powers Menu → Findings → Year by year. The dashboard itself isn’t inside the app.",
  },
  {
    question: "What was Google My Maps used for?",
    topic: "Data",
    keywords: /\bmy ?maps\b|\bgoogle earth\b|\bfinal_segments\b/i,
    answer:
      "The team built the final road segment map (383 segments and the 8 wards) in Google My Maps while checking lanes on aerial images and Street View. That map is the Final_Segments.kmz download on the Road segments data page and on Sources; open it in Google Earth or import it into Google My Maps.",
  },
  {
    question: "What is the Google Colab notebook?",
    topic: "Data",
    keywords: /\bcolab\b|\bnotebook\b|\bpython\b/i,
    answer:
      "Google Colab is the Python notebook the team used to build the rankings, maps and files in this app from the City’s data: it matches traffic counts and crashes to road segments and ranks every ward. It shows how the work was done; the City doesn’t need it to update the rankings. City admins can open it from Menu → Update data → Google Colab, with a step-by-step guide.",
  },
  {
    question: "How close does a count or crash have to be to a segment?",
    topic: "Data",
    keywords:
      /\bmatch(?:ing|ed)? distance\b|\b150 ?m(?:eters?|etres?)?\b|\b490\b|\bhow (?:close|near|far)\b[^?]*\b(?:count|crash|collision|segment|road|match)|\bwithin how (?:far|many)\b/i,
    answer:
      "A traffic count or crash is matched to a road segment only when it’s on the same street name and within 150 meters (about 490 feet) of the segment’s line; the nearest segment wins. A “From” crash is first moved the reported distance and direction from its cross street. The crash heat map on the map uses a wider radius (about 650 feet) only for display; it doesn’t change any counts.",
  },
  {
    question: "What doesn’t the app do?",
    topic: "Using the app",
    keywords:
      /\bwhat (?:can['’]?t|doesn['’]?t|does not|won['’]?t|will not|cannot) (?:the app|it|you|norman flow|this app) do\b|\blimitations?\b|\bwhat (?:isn['’]?t|is not) (?:included|covered)\b/i,
    answer:
      "Norman Flow only ranks and explains. It doesn’t recommend road projects, fixes or funding (the City asked for ranked lists, not recommendations), doesn’t analyze why crashes happen, and doesn’t rate crash severity: every police-recorded crash counts the same. Roads with no traffic count and collector roads aren’t ranked. I also can’t see feedback people send to the City.",
  },
  {
    question: "How do I restore the original rankings?",
    adminOnly: true,
    topic: "Using the app",
    keywords:
      /\brestore\b|\boriginal (?:rankings|data)\b|\bstart over\b|\bgo back to (?:the )?(?:original|fy26|base)\b|\bundo\b/i,
    answer:
      "Menu → Update data → Start over → Restore official rankings (it names the year, e.g. FY27). It asks first and offers to save your current rankings as a version, then removes imported files and goes back to the latest official version: the last year an admin finalized, or the FY26 rankings that came with the app before any. Saved versions are kept, and Undo last analysis run can bring the previous run back.",
  },
  {
    question: "What if my file’s columns are in a different order or named differently?",
    topic: "Using the app",
    keywords:
      /\b(?:fix (?:the |a |my )?(?:file )?format|file format|layout|re-?arrange|re-?order|column order|different columns?|wrong columns?|columns? (?:are )?(?:named|called|in a different)|header (?:on|in) row|renamed? (?:the )?(?:columns?|headers?)|clean(?:er|ing)? (?:the )?(?:file|data)|typos? in (?:the|my) file)\b/i,
    answer:
      "Use Fix file format (Menu → Update data for City admins, and on the /landing page). Choose the count or crash file (.xlsx, .xls or .csv, any name); it shows “Your column → Accepted column” with 3 sample values from each, and you can change any match or mark it “Not in my file”. It writes the accepted layout (sheet name, header on row 1, column names and order), keeps any extra columns at the end, and checks every value against the original before you can download it: “Checked: X rows × Y columns, 0 values changed.” This only rearranges your columns. Your data stays exactly the same. Check for possible typos is optional and only suggests fixes; approved ones go into a separate _cleaned file with a change log. Nothing is uploaded.",
  },
  {
    question: "How do I add a file?",
    adminOnly: true,
    topic: "Using the app",
    keywords:
      /\b(?:add|upload|import|load|bring in)\b[^?]*\b(?:data|files?|counts?|crash(?:es)?|collisions?|year)\b|\bnew data\b/i,
    answer:
      "Menu → Update data → Add new data & re-rank. Choose a new year of the City’s traffic counts, a police crash export, or both, with any file name. The app matches them to each road segment, shows a preview of what matched and which ranks change in each ward, and re-ranks all 8 wards when you confirm. It also takes the Norman Flow Excel tool, Colab’s rankings CSV and map files. To publish it for everyone, use Finalize data on the Account page.",
  },
  {
    question: "Can I save versions of the rankings?",
    adminOnly: true,
    topic: "Using the app",
    keywords: /\bsav(?:e|ed|ing) (?:a |my )?(?:versions?|rankings|copy)\b|\bversions?\b/i,
    answer:
      "Yes: Menu → Update data → Saved versions. Save current rankings keeps the files you added and your settings under a name; Load brings them back, and you can rename, download (a file you can open on another device) or delete each one. Signed in, saved versions sync across your devices.",
  },
  {
    // Everyone but City admins (admins get "Where is the Excel tool?").
    question: "What is the Excel tool?",
    citizenOnly: true,
    topic: "Using the app",
    keywords: /\bexcel tool\b|\bxlsm\b|\bmacro(?:-enabled)? workbook\b/i,
    answer:
      "The Norman Flow Excel tool is the team’s macro-enabled workbook that reruns the rankings when the City gets new traffic counts or crash reports. It’s for City staff: admins open it from Menu → Update data → Excel tool. The rankings you see here come from the same data, and Rankings can download them as Excel.",
  },
  {
    // For everyone but City admins: the update tools aren't theirs to use.
    question: "Can I update the data?",
    citizenOnly: true,
    topic: "Using the app",
    keywords:
      /\b(?:excel tool|xlsm|macro|workbook|google colab|colab|notebook|update (?:the )?(?:data|rankings)|upload|add (?:a |new )?(?:file|data)|import|re-?rank|restore(?: the)? original|\brestore\b|start over|sav(?:e|ed|ing) (?:a |my )?versions?|versions?|timeline|lessons learned|raw (?:data )?files?|diagnostics|lane checks?)\b/i,
    answer:
      "Updating the data is done by City of Norman staff with an admin account, so those tools aren’t shown here. Staff add new traffic counts and crash files in Menu → Update data, which re-ranks every ward; the Norman Flow Excel tool and the team’s Google Colab notebook are other ways they can rerun the rankings, and Restore official rankings and saved versions live there too. The rankings you see use Traffic counts {countYears} · Crashes {crashYears}. Menu → Data → Sources explains where every number comes from.",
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
    question: "What’s the difference between LOS C and LOS E?",
    topic: "Rankings",
    keywords: /\blos\s*c\b.*\blos\s*e\b|\blos\s*e\b.*\blos\s*c\b|(?:what is|what’s|what's|explain)\s+los\s*c\b|capacity level/i,
    answer: `LOS E is the most daily traffic a road can carry before it turns stop-and-go; the official rankings use it. LOS C is a lower level where traffic still flows comfortably, so its capacities are smaller (a 2-lane arterial: ${officialCapacities["2-lane arterial"].c?.toLocaleString("en-US")} at LOS C, ${officialCapacities["2-lane arterial"].e.toLocaleString("en-US")} at LOS E) and V/C ratios are higher. Switch with Capacity level on Rankings or Menu → Data. LOS C is a personal what-if, not the official rankings; road types with no LOS C value use their LOS E capacity.`,
    source: "ACOG roadway capacity guidelines",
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
    question: "How do I change a road for construction?",
    topic: "Using the app",
    keywords: /\b(?:change|edit|set)\b.*\b(?:road type|lanes?|road)\b.*\bconstruction\b|\bconstruction\b|\broad changes?\b|\bchange (?:a |the )?road type\b|lane closure|lose a lane/i,
    answer:
      "Open the road’s page, its Rankings row menu or its map card and tap Change road type. Pick the new ACOG road type (one-way streets take a lane count), check the new capacity and V/C, add an optional reason and start and end dates, then Save change. All 24 lists re-rank right away. Menu → Data → Road changes lists every change with Edit and Undo. It’s your own what-if unless a City admin makes it official. The app shows the effect only; it doesn’t recommend construction or projects.",
  },
  {
    question: "How is V/C calculated?",
    topic: "Rankings",
    keywords: /v\/?c|capacity|capacities|ratio|los e/i,
    answer: `V/C is the highest recorded two-way daily traffic volume divided by the road’s LOS E capacity. Capacity comes from the ACOG table, using the segment’s lane count (from City street data or a team aerial check) and facility type. For example, the guidelines list ${officialCapacities["2-lane arterial"].e.toLocaleString("en-US")} vehicles per day for a 2-lane arterial and ${officialCapacities["4-lane arterial, divided"].e.toLocaleString("en-US")} for a 4-lane divided arterial.`,
    source: "ACOG roadway capacity guidelines",
  },
  {
    question: "Why do the traffic count years and crash years differ?",
    topic: "Data",
    keywords:
      /\b(?:count|traffic|fy)\b.{0,20}\byears?\b.*\b(?:crash|collision)|\b(?:crash|collision)\w*\b.{0,20}\b(?:years?|dates?)\b.*\b(?:count|traffic|fy\s?\d\d)|\bfy\s?\d\d\b.*\b20\d\d\b|\b20\d\d\b.*\bfy\s?\d\d\b/i,
    answer:
      "They’re different data, so both are correct. Traffic counts come from the City’s count years, Traffic counts {countYears} (fiscal years, July to June, counted every year or two). Crash records are police reports by calendar date, Crashes {crashYears}. The app names them apart everywhere: “Traffic counts {countYears} · Crashes {crashYears}”.",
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
      "Police crash records {crashDates} (Crashes {crashYears}; the last year is partial). Traffic counts are separate: count years {countYears}. Duplicates, parking-lot crashes and crashes with no usable location are removed first. An intersection crash counts for both roads that meet there.",
  },
  {
    question: "Where does the data come from?",
    topic: "Data",
    keywords:
      /where.*(data|come from)|source|city data|files? (are|is) (included|bundled)/i,
    answer:
      "City traffic counts (count years {countYears}, collected by ACOG), City police crash records ({crashYears}, by calendar date), the ACOG capacity table, City street centerlines with lanes, City Council ward boundaries and the team’s aerial and Street View lane checks. Menu → Sources lists each one. The app ships with our 2026 results from the team’s Excel tool.",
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
      "Add new data & re-rank takes the City’s traffic count workbooks and police crash exports (.xlsx or .csv, any file name), the saved Norman Flow Excel tool workbook, Colab’s norman_flow_rankings.csv, and GeoJSON, KML or KMZ road, ward or crash map files. Rankings export to XLSX, and Rankings can also save a PDF.",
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

/** The questions to suggest (chips, Questions sheet, Chatbot tips): never the hidden ones. */
export const suggestedFaqs = (admin: boolean) =>
  faqsFor(admin).filter((f) => !f.hidden);

/** The FAQ for this person: admin-only answers only for City admins. */
export const faqsFor = (admin: boolean) =>
  faqs.filter((f) => (admin ? !f.citizenOnly : !f.adminOnly));
