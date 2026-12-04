// The chatbot's guide to every screen and setting in the app: what each one
// does and where to find it. It is sent with every AI question
// (src/analysis/chatContext.ts), answers "how do I…" questions offline
// (src/analysis/chat.ts), and gives the "Open …" buttons under answers
// (src/analysis/chatLinks.ts).
//
// Lists that exist in code (map layers, sort options, ranking types, Menu
// groups, app colors, fonts, text sizes) are read from that code, so they
// can't drift. `__tests__/app-guide.test.ts` fails when a Menu item or map
// layer is missing here, or a link points at a page that doesn't exist.
// Pure TypeScript: no React Native imports.
import { cleaningAnswer, keepAnswer } from "./cleaningHelp";
import { mapLayerInfo } from "../analysis/mapLayers";
import { appColors } from "../theme/palette";
import { fontChoices, textSizes } from "../theme/vision";
import { menuGroups } from "./menuGroups";
import { kinds, sortFields, sorts } from "./rankingOptions";
import { fillWatchLine } from "./watchLine";
import { privacyFull } from "./privacy";

export type GuideLink = { label: string; path: string };

export type GuideEntry = {
  id: string;
  /** Where it is, e.g. "Map → Data layers → Ward boundaries". */
  where: string;
  /** What it does and how to use it, in plain words. */
  text: string;
  /** Questions this entry answers. */
  keywords: RegExp;
  /** A button under the answer that goes straight there. */
  link?: GuideLink;
  /** Only City admins see this place (Update data, the Excel tool, Colab). */
  adminOnly?: boolean;
};

const list = (items: readonly string[]) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

const layerNames = Object.values(mapLayerInfo).map((l) => l.label);
const layerLines = Object.values(mapLayerInfo)
  .map((l) => `${l.label} (${l.description.replace(/\.$/, "")})`)
  .join("; ");

export const appGuide: GuideEntry[] = [
  // Home
  {
    id: "home",
    where: "Home tab",
    text: "Home shows a greeting, which data is loaded, a small map of Norman (tap it to open the full map), three key cards (Ranked roads, Over capacity, Watch list; each opens its list), Rankings by ward (Ward 1 to 8 chips that open that ward's Combined list), two buttons (At a glance and More about this data), and For you at the bottom. The ? button at the top opens the tours; the round account button opens Sign in or your Account page.",
    keywords: /\bhome\b(?: page| screen| tab)?|\bkey cards?\b|\bgreeting\b/i,
    link: { label: "Open Home", path: "/" },
  },
  {
    id: "for-you",
    where: "Home → For you (at the bottom of Home)",
    text: "For you shows your pinned roads and wards (up to 6) and the last 3 road pages you opened. Pin with Pin to Home on a road page or on a ward's Rankings view. The ⋯ menu has Edit pins (reorder or remove), Clear recently viewed and Hide from Home; Menu → Settings → Show 'For you' on Home brings it back. It only shows once something is pinned or viewed. Signed in, it follows your account.",
    keywords:
      /\bfor you\b|\bpin(?:s|ned|ning)?\b|\brecently viewed\b|\bfavou?rites?\b|\bbookmark|\bsave (?:a )?(?:road|ward) to home\b/i,
    link: { label: "Open Home", path: "/" },
  },
  {
    id: "ward-shortcuts",
    where: "Home → Rankings by ward",
    text: "The Ward 1 to 8 chips under Home's number cards open that ward's Combined ranking.",
    keywords: /\brankings by ward\b|\bward (?:chips|shortcuts)\b/i,
    link: { label: "Open Home", path: "/" },
  },
  // What-ifs
  {
    id: "capacity-level",
    where: "Rankings (above the list) or Menu → Data → Capacity level",
    text: "Capacity level switches V/C between LOS E – road is full (official) and LOS C – traffic flows comfortably. LOS C capacities are smaller, so V/C ratios are higher and V/C and Combined re-rank right away. The 3-lane City row has no LOS C value and keeps its LOS E capacity. While LOS C is on, a banner says so with a button back to LOS E. It's a personal what-if, saved with saved versions and printed on exports.",
    keywords: /\blos\s*c\b|capacity level|level of service c/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  {
    id: "road-changes",
    where: "A road's page, its Rankings row menu or its map card → Change road type; Menu → Data → Road changes",
    text: "Change road type picks another ACOG road type for a segment (one-way streets take a lane count), shows the new capacity and V/C before you save, and takes an optional reason and start and end dates. All 24 lists re-rank. Road changes lists every change (old → new type, capacity, V/C, rank change in each ward, reason, dates) with Edit, Undo, Undo all and Before vs after; after an end date it asks \"Construction ended – change back?\". Changed segments show a Changed tag (a cone with Construction when there's a reason or dates) and the map has a Road changes layer. City admins can make a change official for everyone. The app shows effects only; it doesn't recommend construction.",
    keywords: /\broad (?:type|changes?)\b|construction|change (?:a |the )?(?:road|lanes?)|lane (?:change|closure)/i,
    link: { label: "Open Road changes", path: "/road-changes" },
  },
  {
    id: "weighting",
    where: "Rankings → Combined (above the list), Menu → Data → Combined weighting, or next to the Combined list on the landing page",
    text: "Combined weighting sets how much V/C and collisions count: Score = V/C weight × V/C rank + Collisions weight × collision rank (adding to 100%), lowest first. Use the slider (5% steps), − / + or the number box, or the quick buttons Official 50 / 50, 70 / 30 V/C and 30 / 70 Collisions. Every Combined list, the map's Combined layer, road pages and Home update live, with ↑/↓ against the official ranks. Anything but 50/50 shows a banner with Back to official 50/50. The V/C and Collisions lists never change, and Finalize data always uses 50/50.",
    keywords: /\bweight(?:ing|s)?\b|50\s*\/\s*50/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  // Map
  {
    id: "map",
    where: "Map (the Search screen)",
    text: "Open the map from Home's map card. At the top: a street search (it suggests spellings and has Browse all roads), the Filters button and the Map style button. On the right: Data layers, Reset view and zoom in/out. Pinch, scroll or double-tap to zoom. Tap a road to see its card (V/C, crashes, ranks, View details, Compare). Tap inside a ward to see that ward's card. On a computer, the side panel can be hidden to give the map the full screen.",
    keywords:
      /\b(?:the )?map\b(?! layers)|\bzoom|\bpan\b|\bsearch (?:for )?(?:a )?(?:street|road)|\bbrowse all roads\b|\breset view\b|\bsegment card\b/i,
    link: { label: "Open the map", path: "/search" },
  },
  {
    id: "basemap",
    where: "Map → Map style button (top right)",
    text: "The Map style button switches between Map and Satellite. With Satellite, Labels on imagery shows street names on the photo. Your choice is saved.",
    keywords: /\bbasemap|\bmap style|satellite|aerial (?:view|imagery|photo)|map type|street labels? on/i,
    link: { label: "Open the map", path: "/search" },
  },
  {
    id: "layers",
    where: "Map → Data layers (the layers button on the right)",
    text: `Data layers lists every map layer with an on/off switch: ${layerLines}. Only one ranking layer (Combined, V/C ratio or Collisions) shows at a time. Tap a layer to open its settings: Opacity, and Line thickness (Border thickness for wards). Reorder changes which layers draw on top. Source file switches and Add data files are at the bottom. On phones Data layers is its own page; on a computer it's a panel beside the map.`,
    keywords:
      /\b(?:data )?layers?\b|\bopacity\b|\bline thickness\b|\breorder\b|\bcrash hotspots?\b|\bdata gaps?\b|\bheat ?map\b/i,
    link: { label: "Open Data layers", path: "/search?panel=layers" },
  },
  {
    id: "ward-display",
    where: "Map → Data layers → Ward boundaries",
    text: "The Ward boundaries card always shows two switches: Ward names turns the “Ward 1” to “Ward 8” labels on or off, and Ward colors turns the shading on or off. Boundaries, roads and filters stay either way. Both choices are saved (and synced to your account when signed in). Ward labels also shrink or hide when you zoom far out.",
    keywords:
      /\bward (?:names?|labels?|colou?rs?|shading|fills?)\b|(?:hide|turn off|remove|show|turn on)\b[^?]*\bwards?\b|\bwards?\b[^?]*\b(?:hide|turn off|remove)\b/i,
    link: {
      label: "Open Data layers",
      path: "/search?panel=layers&focus=wards",
    },
  },
  {
    id: "ward-styles",
    where: "Map → Data layers → Ward boundaries → settings",
    text: "Open the Ward boundaries card's settings. Apply to picks All wards or one ward (1 to 8). Opacity changes the ward color (0% turns the color off and keeps the boundary) and Border thickness changes the outline. A ward with its own look shows “Custom”; Reset this ward and Reset all put the defaults back.",
    keywords:
      /\bward (?:opacity|borders?|outlines?|styles?)\b|\bborder thickness\b|\bapply to\b|\b(?:one|single|each) ward'?s? (?:colou?r|look|style)/i,
    link: {
      label: "Open Data layers",
      path: "/search?panel=layers&focus=wards",
    },
  },
  {
    id: "ward-focus",
    where: "Map → Data layers → Ward boundaries → Ward focus",
    text: "Ward focus (Citywide or Ward 1 to 8) zooms the map to one ward, fades the others, ranks the ranking layer within that ward and lists its top 5 roads. Each road in the list opens its road page.",
    keywords: /\bward focus\b|\bfocus on (?:a |one )?ward\b|\bzoom (?:in )?to (?:a |one )?ward\b/i,
    link: {
      label: "Open Data layers",
      path: "/search?panel=layers&focus=wards",
    },
  },
  {
    id: "hotspots",
    where: "Map → Data layers → Crash hotspots",
    text: "Crash hotspots shows crash density, numbers the top 10 crash segments, and has a year filter and a Crash locations switch for the crash points. It's off by default.",
    keywords: /\bhotspots?\b|\bcrash (?:locations?|points?|density)\b/i,
    link: { label: "Open Data layers", path: "/search?panel=layers" },
  },
  {
    id: "filters",
    where: "Map → Filters",
    text: `Filters on the map: Ward (Citywide or 1 to 8), Ranking with Show only (all, Top 10, Top 20, all ranked), Watch list (V/C {watchLine}+ or over capacity 1.0+), Traffic count (has one or none), Has collisions, Lane type, and a crash-year range. Active filters show as removable chips; Reset filters clears them. Filters only change what the map shows, never the rankings.`,
    keywords: /\bfilters?\b|\blane type\b|\bshow only\b|\btop (?:10|20) (?:on|only)/i,
    link: { label: "Open the map", path: "/search" },
  },
  // Rankings
  {
    id: "rankings",
    where: "Ranks tab",
    text: `Rankings lists the ranked road segments. The toolbar: Ward (Ward 1 to 8, or All wards for reference) first, then the list (${list(kinds.map((k) => `${k.label}: ${k.description}`))}), as in the Excel tool, then Sort, Search, Save as PDF, Download and At a glance. Tap a row to open its road page; tap the arrow to expand it (V/C rank, collision rank, highest traffic, LOS E capacity, then Show on map, Road details and Compare). Ties share a rank and show “(tie)”. Your last ward and ranking type are remembered.`,
    keywords:
      /\branks?\b(?: tab| page| screen)|\brankings? (?:page|screen|tab|list)\b|\bexpand (?:a )?row\b|\bchange (?:the )?ward\b|\bpick (?:a )?ward\b|\bward picker\b|\branking type\b/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  {
    id: "sort",
    where: "Ranks → Sort",
    text: `Sort by ${list(sortFields.map((f) => sorts[f]))} (Combined score only on the Combined list), with Order ascending or descending. The Sort sheet also has the Show status labels switch, which turns the Over capacity, Watch list, Room to spare and No count yet labels on the rows on or off. Sorting never changes the ranks.`,
    keywords: /\bsort|\border (?:by|of)\b|\bstatus labels?\b|\broom to spare (?:labels?|pills?)\b|\bhide (?:the )?labels?\b|\bascending|descending/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  {
    id: "rank-search",
    where: "Ranks → Search",
    text: "The search button on the Rankings toolbar opens a box that filters the list by road name. The X closes and clears it.",
    keywords: /\bsearch (?:the )?(?:rankings?|list)\b|\bfind a road in (?:the )?rankings?\b/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  {
    id: "report",
    where: "Ranks → Save as PDF and Download",
    text: "Save as PDF makes a report of every row in the ward and ranking showing (rank, road, from → to, V/C, crashes, combined, status, ties marked). Download saves the rankings as an Excel workbook: the current ward or all wards, with All segments, Unmatched and Run info sheets.",
    keywords: /\bpdf\b|\breport\b|\bdownload (?:the )?rankings?\b|\bexport\b|\bexcel (?:file|download|export)\b|\bprint\b/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  {
    id: "glance",
    where: "Ranks → At a glance (also on Home)",
    text: "At a glance sums up Citywide or one ward: ranked roads, over capacity, watch list, the #1 road on the current list and roads with no traffic count yet. Every line opens its road or list. Pick the ward at the top.",
    keywords: /\bat a glance\b|\bward summary\b|\bsummary (?:of|for) (?:a |the )?ward\b/i,
    link: { label: "Open At a glance", path: "/glance" },
  },
  {
    id: "moves",
    where: "Ranks → rank changes",
    text: "After an import, a saved version or a restore, rows show ↑N, ↓N or New for how their rank moved; tapping one opens What changed. Hide changes above the list turns these off.",
    keywords: /\b(?:rank )?(?:moves?|changes?) (?:arrows?|since)\b|\bhide changes\b|\bwhat changed\b/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  // Road pages and Compare
  {
    id: "road-page",
    where: "Road details page (tap a road in Rankings, the map card or the watch list)",
    text: "A road page shows the road, from → to, length, wards, lanes and LOS E capacity; its V/C, crashes, highest count and ranks (citywide and per ward, ties marked); traffic counts by year and crashes by year; the top police-recorded crash reasons; and buttons for Show on map, Share and Compare. The segment number and its start and end coordinates are at the bottom.",
    keywords: /\broad (?:details?|page)\b|\bsegment (?:details?|page)\b|\bshare (?:a )?road\b|\bcoordinates\b|\blat(?:itude)?\b|\bstart and end\b/i,
    link: { label: "Open Rankings", path: "/ranks" },
  },
  {
    id: "compare",
    where: "Compare (from a road page, a ranking row or the map card)",
    text: "Compare puts two roads side by side: status, traffic, capacity, lanes, crashes, ward and citywide ranks, and a police-recorded crash trend. The Compare button offers the last other road you opened (“Compare with …”) or a search. Swap road and Clear comparison are on the page.",
    keywords: /\bcompar(?:e|ing|ison)\b|\bside by side\b/i,
    link: { label: "Open Compare", path: "/compare" },
  },
  // Chatbot
  {
    id: "chats",
    where: "Chatbot → Chats",
    text: "The Chats button lists your past chats newest first. Start a New chat, rename or delete one, or Delete all chats. Signed in, chats are saved to your account; as a guest they last for this visit only. Questions opens suggested questions from the data and common questions.",
    keywords: /\bchats?\b(?! ?bot)|\bchat history\b|\bnew chat\b|\bdelete (?:a |my |all )?chats?\b|\bsuggested questions\b/i,
    link: { label: "Open the Chatbot", path: "/chat" },
  },
  // Menu
  {
    id: "menu",
    where: "Menu tab",
    text: `The Menu has a search box, tiles for Dark mode and Tours, who's signed in, and one list: ${list(menuGroups.map((g) => `${g.title} (${g.summary})`))}. Sign out (or Sign in) is at the bottom.`,
    keywords: /\bmenu\b|\bmenu search\b|\bwhere (?:is|are|can i find)\b/i,
    link: { label: "Open the Menu", path: "/menu" },
  },
  {
    id: "findings",
    where: "Menu → Findings",
    text: `Findings has Key findings (over capacity, the watch list, #1 citywide and each ward's top road), the Watch list (V/C {watchLine} and up, citywide; 0.80 for everyone, and City admins can set their own view) and Year by year (each count year ranked on its own, with that year's top 20).`,
    keywords: /\bkey findings\b|\bwatch list\b|\byear by year\b|\bfindings\b/i,
    link: { label: "Open Findings", path: "/section/findings" },
  },
  {
    id: "how-it-works",
    where: "Menu → How it works",
    text: "How it works has How a score is calculated (with a worked example), the Glossary (search terms, A to Z) and ACOG network capacities (the capacity table and what-if presets).",
    keywords: /\bhow (?:a |the )?score is calculated\b|\bglossary\b|\bacog (?:network )?capacit|\bpresets?\b|\bwhat-?if\b/i,
    link: { label: "Open How it works", path: "/section/how-it-works" },
  },
  {
    id: "crashes",
    where: "Menu → Crashes",
    text: "Crashes has Crash data (by segment, ward and year), Crash reasons (police-recorded, for reference only) and When and where crashes happen (time of day, day of week, month and season, intersection or along the road).",
    keywords: /\bcrash (?:data|reasons?|pages?)\b|\bhow crashes happen\b|\bwhen and where crashes happen\b|\btime of day\b|\bday of (?:the )?week\b/i,
    link: { label: "Open Crashes", path: "/section/crashes" },
  },
  {
    id: "data",
    where: "Menu → Data",
    text: "Data has Data in this analysis, Sources (each with its link to City of Norman Open Data where there is one), Downloads (the City count files, our results and tools) and the City of Norman interactive map and City Council ward map.",
    keywords: /\bsources?\b|\bdownloads?\b(?! (?:the )?rankings)|\bdata in this analysis\b|\bopen data\b|\bcity (?:council )?(?:ward )?map\b/i,
    link: { label: "Open Data", path: "/section/data" },
  },
  {
    id: "update",
    adminOnly: true,
    where: "Menu → Update data",
    text: "Update data has three groups. Update: Add new data & re-rank (choose a new year of traffic counts or a police crash export, any file name; the app matches them and re-ranks every ward. It also accepts the Excel tool, Colab’s rankings CSV and map files), Fix file format (for a correct count or crash file whose layout is different: other column order or names, extra columns, another sheet name, the header on a later row, or CSV; it shows “Your column → Accepted column” with 3 sample values, lets you change any match or mark it “Not in my file”, keeps extra columns at the end, checks every value against the original (“Checked: X rows × Y columns, 0 values changed.”) before Download fixed file (name_formatted.xlsx) or Use this file to re-rank, and never changes the data or the original; the optional Check for possible typos only suggests fixes, which go into a separate _cleaned file with a change log when approved. It runs on the device; nothing is uploaded. Also on /landing), Import reports (every traffic count or crash file imported, newest first; each report lists every row with the row number from the admin's own file: rows used and the segment each went to, and rows not used grouped by reason (counts: not matched to a segment, collector road, typo or no number, duplicate count; crashes: duplicates skipped with the row kept, parking lot / private property, outside Norman, missing or invalid location, not on a study segment, already loaded), with Download Excel (one sheet per reason) and Download CSV so staff can fix their file and import it again; also from “See full report” on the import preview and on What changed; the file itself is never changed), What changed last update, Data files, the Excel tool, Google Colab, Analysis settings and Compare versions (a switch that puts a Compare button on every screen: switch the whole app between the Original data and each upload, or see two versions side by side). Saved versions: Save current rankings, Open a saved file, and Load, Rename, Download or Delete each version. Start over: Restore official rankings (named for the year it goes back to, e.g. “Restore official rankings (FY27)”: the latest finalized version, or the bundled FY26 data before any; asks first and offers to save) and Undo last analysis run.",
    keywords:
      /\bupdate (?:the )?data\b|\badd (?:new )?data\b|\bre-?rank\b|\bimport\b|\bupload\b|\bnew (?:counts?|files?|data)\b|\bsaved versions?\b|\bsave (?:my |current )?rankings\b|\brestore\b|\bundo\b|\bstart over\b|\banalysis settings\b|\bdata files\b/i,
    link: { label: "Open Update data", path: "/section/update" },
  },
  {
    id: "cleaning",
    adminOnly: true,
    where: "Menu → Update data → Add new data & re-rank (the import preview)",
    text: `${cleaningAnswer} ${keepAnswer}`,
    keywords:
      /\bclean(?:ed|s|ing)?\b(?! (?:the )?file format)|\bkeep original\b|\bkeep (?:a |the )?duplicates?\b|\baccept all\b|\bfull details\b/i,
    link: { label: "Open Add new data", path: "/import" },
  },
  {
    id: "excel",
    adminOnly: true,
    where: "Menu → Update data → Excel tool (also on Downloads)",
    text: "The Excel tool page has the macro-enabled workbook to download (it needs Excel on a computer), a walkthrough video and a view-only web preview. In the workbook: Start Here → 1. Import data files → 2. Update Rankings, save, then choose the workbook in Add new data & re-rank. Two more sheets, linked from Start Here: Data Report (what the last Update Rankings used and left out, and why: count values used or not, with reasons like one direction only or a typo, and crashes placed or left out, like parking lots or no location) and File Format Guide (the column names new count files and the police crash file need, with examples, and what to do when a column is renamed).",
    keywords: /\bexcel tool\b|\bxlsm\b|\bmacro/i,
    link: { label: "Open the Excel tool", path: "/about/excel" },
  },
  {
    id: "colab",
    adminOnly: true,
    where: "Menu → Update data → Google Colab (also on Downloads)",
    text: "The Google Colab page has step-by-step instructions, Open in Colab, the notebook download and the files used in its steps. The notebook makes norman_flow_rankings.csv, which you choose in Add new data & re-rank.",
    keywords: /\bcolab\b|\bnotebook\b|\bpython\b/i,
    link: { label: "Open Google Colab", path: "/about/colab" },
  },
  {
    id: "settings",
    where: "Menu → Settings",
    text: `Settings: Appearance with App color (${list(appColors.map(([name]) => name))}), Font (${list(fontChoices.map((f) => f.label))}) and Text size (${list(textSizes.map((t) => t.label))}); then Dark mode, Bold text, Show 'For you' on Home, Colorblind-friendly colors and Reset appearance; City admins also get Admin (their own watch line, which only changes their view). Dark mode is also a tile at the top of the Menu.`,
    keywords:
      /\bsettings?\b|\bapp colou?r\b|\btheme\b|\bfont\b|\btext size\b|\bbigger text\b|\blarger text\b|\bdark mode\b|\bbold text\b|\bcolou?r ?blind\b|\breset appearance\b|\bappearance\b/i,
    link: { label: "Open Settings", path: "/section/settings" },
  },
  {
    id: "help",
    where: "Menu → Help",
    text: "Help has Tours, Resume tour (after you leave one early), Chatbot tips (common questions) and Install app (add Norman Flow to your home screen).",
    keywords: /\bhelp\b|\binstall\b|\bhome screen\b|\bchatbot tips\b|\bcommon questions\b/i,
    link: { label: "Open Help", path: "/section/help" },
  },
  {
    id: "tours",
    where: "Tours (the ? button, the Tours tile in Menu, or Menu → Help → Tours)",
    text: "Three tours: Short, Detailed (every page and button, in sections: Home, Map, Rankings, Road page, Search & Chatbot, Data & Updates, Settings & Account, Feedback, Admin tools, Help & About; the step list shows the sections so you can jump to one; admin tools are the real screens for admins and read-only Sample screens for everyone else) and Presentation (the team's presentation: Home, the map, a road on the map, Search, Rankings, updating the data, account, feedback, the City's admin tools as samples for non-admins, and the Chatbot last). Opening the app starts on the Presentation tour screen: Start tour or Go home. Each step shows “Step N of M” (tap it to jump), with Back, Next and Finish tour. If you stop early, Menu → Help → Resume tour picks up where you left off.",
    keywords: /\btours?\b|\btutorial\b|\bwalkthrough\b|\bguide me\b|\bshow me around\b/i,
    link: { label: "Open Tours", path: "/welcome" },
  },
  {
    id: "about",
    where: "Menu → About and Our ideas: improving the data",
    text: "About has About Norman Flow (the team and app version), What's strong / what's missing and (for City admins) Timeline & lessons learned. Our ideas: improving the data (a few points on the data behind the lists; the City asked for ranked lists, not recommendations) is its own row in the Menu.",
    keywords: /\babout (?:norman flow|the (?:app|team))\b|\bteam\b|\bversion\b|\btimeline\b|\bwhat'?s strong\b|\brecommendations?\b|\bnotes on the data\b/i,
    link: { label: "Open About", path: "/section/about" },
  },
  {
    id: "landing",
    where: "Menu → About → Landing page (simple lists), or Back to the landing page on the start screen",
    text: "The landing page shows all 24 ranked lists (V/C ratio, Collisions and Combined for each of the eight wards) on one simple page, with Show top, exports and printing. Menu → About → Landing page (simple lists) opens it from anywhere in the app, including the home-screen app; in a browser, Back also returns to it after Explore in the Norman Flow app. Its ward and Show top choice are kept while the tab or app stays open.",
    keywords: /\blanding\b|\bsimple (?:lists?|page|view)\b|\b24 (?:ward )?lists\b|\bback to the (?:website|first page|lists)\b/i,
    link: { label: "Open the landing page", path: "/landing" },
  },
  {
    id: "feedback",
    where: "Menu → Send feedback to the City (and Report something about this road on each road page)",
    text: "Anyone, guest or signed in, can send the City a message: pick a category (Road damage / pothole, Traffic or signals, Data in this app, Other), add a subject and message (up to 2,000 characters), optionally a road, your location or a pin dropped on the map, up to 3 photos (resized, with photo details such as location removed) and your name and email if you'd like a reply. It's not for emergencies: for danger on the road call 911, and use the City of Norman's service request system for official requests. After sending it says “Sent to the City inbox.” You can edit a report for 20 minutes after sending (Edit report on the confirmation, or Menu → My reports); a guest can only edit from the device they sent it from. There's a short wait between sends and a daily limit. Feedback never changes the rankings.",
    keywords:
      /\bfeedback\b|\bmy reports?\b|\bedit (?:my |a |the )?report\b|\breport (?:a |something|this|an? )?(?:problem|issue|pothole|road)?\b|\bpothole\b|\bcontact the city\b|\bsend (?:a )?(?:message|photo)s? to the city\b|\bcomplain/i,
    link: { label: "Send feedback", path: "/feedback" },
  },
  {
    id: "admin",
    adminOnly: true,
    where: "Settings → Admin and Menu → Inbox (City admins only)",
    text: "City of Norman admins have a few extra tools: their own watch line (Settings → Admin or the top of the Watch list page; it only changes their own view, everyone else sees 0.80), the Inbox in the Menu (every admin sees every message, including admins added later; read, archive, star, a private note and delete (to Deleted for 30 days, with Restore, Undo, delete-before-a-date and Empty deleted) are just for that admin; Inbox, Starred, Archived and Deleted views; Select for bulk actions; reply by email, and pass reports along with Email, Share, Download PDF or Export CSV, leaving out the sender's contact info unless they tick the box), the Update data pages, and Finalize data with Official versions at the bottom of the Account page. Admins can't delete feedback, edit rankings by hand, or change anyone's role; roles are set only by the project owner. Menu search finds these by any related word for admins (final, official, publish, revert, inbox, reports, Watch line, threshold, 0.80…). Non-admins don't see these; searching for them says “That’s for City admin accounts.”",
    keywords:
      /\badmins?\b|\binbox\b|\badministrator\b|\bcity staff (?:tools|settings)\b/i,
  },
  {
    id: "finalize",
    adminOnly: true,
    where: "Menu → Account, at the bottom: Admin (City admins only)",
    text: "Finalize data publishes the data an admin uploaded (Update data → Add new data & re-rank) as the official rankings for everyone: every phone, installed app, the website and the /landing page switch to it the next time they open, or within a few minutes if they're open. It asks three times, shows a summary (years, segments, police-recorded crashes, ranked roads and rank changes per ward) and needs FINALIZE typed. Until then an upload only changes the admin's own view. Official versions lists every published version with who published it and when, and every switch (“Reverted to Original FY26 data by … on …”). The Official year selector lists every finalized year (FY26 original, FY27, FY28…); pick one and tap “Make … official for everyone” to make it the official base for everyone (Restore official rankings then goes back to it). It takes the same warnings or more: who is official now and what you switch to, a summary of what changes (years, segments, crashes, ranked roads, rank changes per ward), a warning that every phone, installed app, the website and /landing switch within a few minutes, then REVERT (an older year) or CONFIRM (a newer year) typed exactly. Only admins see it; everyone else gets whatever version is official. Cancel is the default on every step. Nothing is deleted: the newer version stays listed and can be made official again. Everyone's app shows “Rankings updated to: …”. Keep the Excel tool in step by importing the same files there. Every finalize or switch needs a short reason (e.g. “FY27 counts checked” or “Reverting a mistake”), shown in Official versions, and after any change no admin can finalize or switch again for 10 minutes (checked on the server; the app says who changed it, when, and how many minutes are left).",
    keywords:
      /\bfinali[sz]e\b|\bpublish(?:ed|ing)?\b|\bofficial (?:data|version|rankings)\b|\bmake (?:it|this) official\b|\beveryone(?:'s)? (?:app|data)\b/i,
    link: { label: "Open Account", path: "/account" },
  },
  {
    id: "account",
    where: "Account page (the round account button, or Menu → Account)",
    text: `Sign in is optional. The Account page changes your Name (for the greeting), Username, Email and Password (Change, or Reset by email), with Sign out and Delete account last; both ask first. Signed in, saved versions, chats and some map choices follow you across devices. Up to 5 accounts are remembered on a device: "Sign in as…" on the sign-in sheet, and Switch account (on the Account page and in the account menu) switches without a password while that account's session is saved, or asks for its password; "Add another account" keeps the current one signed in; each has "Remove from this device". Sign out signs out only the current account and moves to the next saved one, or to guest. Forgot password emails a link to the website's reset page, which works on any device. Can you see my password? ${privacyFull}`,
    keywords:
      /\baccount\b|\bsign (?:in|out|up)\b|\blog ?(?:in|out)\b|\bpassword\b|\busername\b|\bemail\b|\bdelete (?:my )?account\b|\bcreate (?:an )?account\b|\bswitch (?:accounts?|users?)\b/i,
    link: { label: "Open Account", path: "/account" },
  },
];

/** Every map layer by name, so a guide test can check none is missing. */
export const guideLayerNames = layerNames;

/** The guide for this person: admin-only places only for City admins. */
export const guideFor = (admin: boolean) =>
  admin ? appGuide : appGuide.filter((g) => !g.adminOnly);

/** The guide as text for the AI's context, with the watch line in use. */
export function appGuideText(watchLine?: number, admin = false) {
  return [
    "APP GUIDE (every screen and setting, and where it is):",
    ...guideFor(admin).map(
      (g) => `- ${g.where}: ${fillWatchLine(g.text, watchLine)}`,
    ),
  ].join("\n");
}

// A question about using the app ("how do I…", "where is…", "hide…").
const usageQuestion =
  /\b(?:how (?:do|can|to|would)|where|can i|could i|is there|are there|find|open|hide|show|turn|change|switch|toggle|set|use|get to|go to|take me|button|page|screen|tab|menu)\b/i;

/** Guide entries that answer a question, best first (most specific first). */
export function guideMatches(question: string, admin = false): GuideEntry[] {
  if (!usageQuestion.test(question)) return [];
  return guideFor(admin)
    .map((g, i) => {
      const m = question.match(g.keywords);
      return m ? { g, score: m[0].length * 100 - i } : null;
    })
    .filter((x): x is { g: GuideEntry; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.g);
}
