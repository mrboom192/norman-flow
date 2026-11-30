import type { Href } from "expo-router";
import type { MapLayer } from "../analysis/mapLayers";
import { joinList, type TourContext } from "../analysis/tourContext";
import type { TourTargetId } from "../components/tourTargets";
import { watchLineLabel } from "./watchLine";

export type TourMode = "short" | "detailed" | "presentation";
export type ActiveTour = { mode: TourMode; step: number };

export const tourNames: Record<TourMode, string> = {
  short: "Short tour",
  detailed: "Detailed tour",
  presentation: "Presentation tour",
};

/** Shown before the detailed tour starts (Start tour / Cancel). */
export const detailedTourIntro =
  "This is the detailed tour. It takes you through every part of Norman Flow, one screen at a time. You can finish or jump to any step whenever you want.";

type Text = string | ((ctx: TourContext) => string);

export type TourStep = {
  /** The screen's path (without query). */
  route: Extract<Href, string>;
  /** Query parameters for the screen, from the loaded data (road pages). */
  params?: (ctx: TourContext) => Record<string, string> | undefined;
  /** What to highlight; none centers the card over the screen. */
  target?: TourTargetId;
  title: string;
  body: Text;
  /** Layers to show or hide on the map during this step (not saved). */
  mapView?: { layers: Partial<Record<MapLayer, boolean>> };
};

const n = (x: number) => x.toLocaleString("en-US");
/** A road page for the citywide #1 combined segment. */
const topRoad = (ctx: TourContext) =>
  ctx.topCombinedId ? { id: ctx.topCombinedId } : undefined;
/** A road page for the (first) over-capacity segment. */
const overRoad = (ctx: TourContext) =>
  ctx.overCapacityId ? { id: ctx.overCapacityId } : undefined;
const overText = (ctx: TourContext) =>
  ctx.overCapacity.length === 1
    ? `${ctx.overCapacity[0]} is the only road over capacity.`
    : ctx.overCapacity.length
      ? `${ctx.overCapacity.length} roads are over capacity: ${joinList(ctx.overCapacity)}.`
      : "No road is over capacity right now.";
const topText = (ctx: TourContext) =>
  ctx.topCombined.length
    ? `${joinList(ctx.topCombined)} ${ctx.topCombined.length === 1 ? "is" : "share"} #1 citywide.`
    : "";

/**
 * The presentation tour: everything we show in the presentation, in order.
 * Numbers come from the loaded data (TourContext), so they stay in sync.
 */
function presentationSteps(): TourStep[] {
  return [
    {
      route: "/",
      target: "home-map",
      title: "Welcome to Norman Flow",
      body: (ctx) =>
        `Norman Flow ranks Norman’s ${n(ctx.segments)} road segments ward by ward for traffic load (V/C) and crashes. Tap the map card for the full map.`,
    },
    {
      route: "/",
      target: "home-greeting",
      title: "Your greeting",
      body: "Home greets you by name when you’re signed in (“Hi, Chloé”, or your username), and says “Welcome to Norman Flow” for guests. The Norman Flow logo and name stay above it.",
    },
    {
      route: "/",
      title: "Install it as an app",
      body: "In a browser, the Install banner (and Menu → Help → Install app) adds Norman Flow to your home screen or desktop. It works on phones and computers, full screen and offline.",
    },
    {
      route: "/",
      title: "Offline",
      body: "Without internet, a small banner says “Offline: showing saved data.” Rankings, road pages and the loaded map keep working; signing in, syncing, map tiles and links wait until you’re back online.",
    },
    {
      route: "/",
      target: "home-account",
      title: "Sign in, or use it as a guest",
      body: "The account button, top right, opens Sign in or Create account. Signed in, it shows your initials. Accounts only sync saved versions; everything else works as a guest.",
    },
    {
      route: "/",
      target: "home-data",
      title: "Home",
      body: (ctx) =>
        `Three key cards: ${n(ctx.ranked)} ranked roads, ${ctx.overCapacity.length} over capacity and ${ctx.watchList} on the watch list. Tap one for its list. At a glance and More about this data are below.`,
    },
    {
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "Menu → Data → Data in this analysis: segments, wards, lane checks, counts, collisions and road types. Each card opens its page.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "The map",
      body: "Zoom, tap a segment for its card, and use Data layers and Filters. Heat layers color the ranked roads; the legend explains the colors.",
      mapView: { layers: { combined: true } },
    },
    {
      route: "/road",
      params: overRoad,
      target: "road-now",
      title: "V/C explained",
      body: (ctx) =>
        `V/C is a road’s highest traffic count divided by its ACOG capacity. Under 1.0 means room to spare; 1.0 or more is over capacity. ${overText(ctx)}`,
    },
    {
      route: "/data/collisions",
      target: "data-source",
      title: "Collisions explained",
      body: "Collisions are police crash reports placed on the segment. A crash at an intersection counts for both roads.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-ranks",
      title: "The combined score",
      body: (ctx) =>
        `Combined = V/C rank + collision rank, lowest first, and ties share a rank. ${topText(ctx)}`,
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "The Rankings screen",
      body: "Switch between Collisions, V/C ratio and Combined; pick each ward or Citywide; sort, search and download. Every row has a status pill: Over capacity, Watch list or Room to spare.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Your last ward and ranking",
      body: "Rankings and the map reopen on the ward and ranking type you last viewed, on this device and in your account when signed in.",
    },
    {
      route: "/ranks",
      target: "ranks-glance",
      title: "At a glance",
      body: "The At a glance button next to the filters opens a summary of the ward or Citywide list selected.",
    },
    {
      route: "/glance",
      target: "glance-page",
      title: "Ward at a glance",
      body: "Ranked roads, over capacity, the watch list, the #1 road on the current list and segments with no traffic count yet. Tap any row to open it, pick another ward at the top, or go back to Rankings.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Status labels",
      body: "Sort has a Show status labels switch: it turns the Over capacity, Watch list and Room to spare labels on the rows on or off together. The app remembers your choice.",
    },
    {
      route: "/ranks",
      target: "ranks-pdf",
      title: "Save as PDF",
      body: "Save the ward and ranking showing as a PDF: rank, road, from → to, V/C, crashes, combined score and status, with ties marked and Page X of Y.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Moved since the last update",
      body: "After new data or Restore original rankings, cards show ↑ or ↓ with how many places a road moved, or New. Tap one for What changed, or use Hide changes.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "A road’s detail page",
      body: "Counts, capacity, lanes, V/C and crashes, the trend across count years, the top police-recorded crash reasons, and (after an update) what changed.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-share",
      title: "Share a road",
      body: "Share sends a link that opens Norman Flow straight to this road, even for someone without the app or an account. Phones use the share sheet; computers copy the link.",
    },
    {
      route: "/compare",
      params: (ctx) =>
        ctx.topCombinedId && ctx.overCapacityId
          ? { a: ctx.topCombinedId, b: ctx.overCapacityId }
          : undefined,
      target: "road-compare",
      title: "Compare two roads",
      body: "Open one road, then another: “Compare with …” puts the two side by side, with one line on why one ranks higher. “Compare…” lets you search.",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: (ctx) =>
        `Roads at V/C ${watchLineLabel} and up: ${ctx.watchList} right now. ${overText(ctx)}`,
    },
    {
      route: "/about/findings",
      target: "findings-list",
      title: "Key findings",
      body: "Menu → Findings → Key findings: the over-capacity road, the watch list, the #1 road citywide and the top road in each ward, each linking to its page.",
    },
    {
      route: "/about/yearly",
      target: "yearly-top",
      title: "Year by year",
      body: "The top roads in each count year, each year ranked on its own counts and crashes. It’s for comparing years and doesn’t change the main rankings.",
    },
    {
      route: "/about/score",
      target: "score-example",
      title: "How a score is calculated",
      body: "The five steps, then a real example from the loaded rankings showing each rank and the score.",
    },
    {
      route: "/about/patterns",
      target: "patterns-filters",
      title: "Crash data, How crashes happen and Crash reasons",
      body: "What police recorded: police-recorded reasons, time of day, day, month and place on the road, by year. Not why crashes happened.",
    },
    {
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "What’s strong, what’s missing, and recommendations",
      body: (ctx) =>
        ctx.recommendations
          .map((r, i) => `${i + 1}. ${r.title}. Based on: ${r.basedOn}`)
          .join("\n"),
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "The chatbot",
      body: "Common questions are one tap away. Ask about a road, and tap its links to open it in Rankings or on the map.",
    },
    {
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "Chats keeps past conversations, newest first. Signed in, they’re saved to your account on every device; as a guest, only for this visit.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Search",
      body: "Misspell a street and “Did you mean…?” suggests the closest roads. A street that isn’t one of ours says “No street found”, with Browse all roads.",
    },
    {
      route: "/about/glossary",
      target: "glossary-search",
      title: "Glossary, Sources and Timeline",
      body: "Every term A to Z (Menu → How it works), every data source (Menu → Data) and the timeline with lessons learned (Menu → About).",
    },
    {
      route: "/about/excel",
      target: "excel-tool",
      title: "Excel tool and Colab",
      body: "Menu → Update data has the Excel tool (needs Excel on a computer) and Google Colab. Downloads are in Menu → Data.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Updating the data",
      body: "Upload new count and crash results, preview what changes, then confirm. Restore original rankings goes back to the FY26 data, and offers to save a version first.",
    },
    {
      route: "/menu",
      target: "menu-list",
      title: "The Menu",
      body: "Tiles for Presenting, Dark mode and Tours, who’s signed in, then one list where each row opens its own page. Sign out is at the bottom.",
    },
    {
      route: "/section/update",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings, open a saved file, and sync versions to your account when signed in.",
    },
    {
      route: "/section/settings",
      target: "menu-appearance",
      title: "Settings",
      body: "Appearance first (App color, Font, Text size), then Dark mode, Bold text and Colorblind colors. Presenting mode is at the bottom.",
    },
    {
      route: "/menu",
      target: "menu-presenting",
      title: "Presenting mode",
      body: "For big screens and projectors: larger text and map lines, fewer small controls, and the screen stays on. Switch it from the Presenting tile at the top of the Menu, or at the bottom of Settings.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account",
      body: "Your name, username, email and password, then Sign out and the red Delete account at the bottom. Open it from your initials, the “Signed in as” line or Menu → Account.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Sign out and delete account",
      body: "Sign out asks once. Delete account asks twice; only the red Delete account button deletes it.",
    },
    {
      route: "/",
      target: "home-help",
      title: "That’s the tour",
      body: "The ? button at the top of every main screen opens all three tours again (also the Tours tile at the top of the Menu).",
    },
  ];
}

/**
 * The detailed tour: everything in the presentation tour plus every button,
 * filter, switch, sheet and setting, one at a time.
 */
function detailedSteps(): TourStep[] {
  return [
    {
      route: "/",
      target: "home-data",
      title: "Welcome to Norman Flow",
      body: (ctx) =>
        `Norman Flow ranks Norman’s ${n(ctx.segments)} road segments ward by ward for traffic load (V/C) and crashes. Home’s three cards: ${n(ctx.ranked)} ranked, ${ctx.overCapacity.length} over capacity, ${ctx.watchList} on the watch list.`,
    },
    {
      route: "/",
      target: "home-greeting",
      title: "Your greeting",
      body: "Home greets you by name when you’re signed in (“Hi, Chloé”, or your username), and says “Welcome to Norman Flow” for guests. The Norman Flow logo and name stay above it.",
    },
    {
      route: "/",
      target: "home-account",
      title: "Help and account buttons",
      body: "Every main screen has two round buttons at the top right: ? for the tours, and the account button (your initials when signed in, a person icon for guests, which opens Sign in or Create account).",
    },
    {
      route: "/",
      title: "Install it as an app",
      body: "In a browser, the Install banner (and Menu → Help → Install app) adds Norman Flow to your home screen or desktop. It works full screen and offline, on phones and computers.",
    },
    {
      route: "/",
      title: "Offline",
      body: "Without internet, a small banner says “Offline: showing saved data.” Rankings, road pages and the loaded map keep working; signing in, syncing, map tiles and links wait until you’re back online.",
    },
    {
      route: "/",
      target: "home-map",
      title: "The map card",
      body: "Study roads and wards, centered on Norman. Dragging scrolls the page; tap the map or expand for the full map. Layers opens Data layers.",
    },
    {
      route: "/",
      target: "home-glance",
      title: "At a glance and More about this data",
      body: "Under the key cards: At a glance sums up the ward or Citywide list selected on Rankings, and More about this data opens Data in this analysis.",
    },
    {
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "Also in Menu → Data. Each card opens a page; coverage, Analysis review and Crash reasons are below.",
    },
    {
      route: "/data/segments",
      target: "data-source",
      title: "A data page",
      body: "Each data page explains where its inputs came from, how the analysis used them and what the loaded files contain, with links to the files.",
    },
    {
      route: "/data/collisions",
      target: "data-source",
      title: "Collisions explained",
      body: "Collisions are police crash reports placed on the segment. A crash at an intersection counts for both roads.",
    },
    {
      route: "/data/capacity",
      target: "data-source",
      title: "Capacity (LOS E)",
      body: "Each road’s capacity comes from ACOG’s table by lane type: how many vehicles a day it’s built to carry.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Find a road or ward",
      body: "Search by street name or ward. Misspelled? “Did you mean…?” suggests the closest roads. A street that isn’t one of ours says “No street found”, and Browse all roads lists every road A to Z.",
    },
    {
      route: "/search",
      target: "map-modes",
      title: "Basemap",
      body: "The button at the top right opens Basemap settings: Map for streets, or Satellite for aerial imagery with or without labels.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Data layers",
      body: "The layers button opens Data layers. The map starts with Combined ranking and Ward boundaries; turn others on or off, open a layer for its settings, or Reorder.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Ward names and ward colors",
      body: "Ward names and Ward colors switch the labels and shading. In Ward boundaries, Apply to sets opacity and border for all wards or one ward (Custom); Reset all clears them.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Ward focus",
      body: "Pick a ward under Ward focus: the map zooms to it, fades the others and lists its top 5 roads for the ranking layer. Tap a road to open it.",
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Heat layers for the rankings",
      body: "Combined ranking, V/C ratio and Collisions color the ranked roads, one at a time: turning one on turns the others off. A dark outline marks over capacity.",
      mapView: { layers: { combined: true } },
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Crash hotspots",
      body: "Crash hotspots shows where crashes were placed. Its options pick years or show each crash location, and numbered markers show the segments with the most crashes.",
      mapView: { layers: { hotspots: true } },
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Data gaps",
      body: "Data gaps marks segments that can’t be ranked: dashed where there’s no traffic count yet, gray for collector roads the City left out.",
      mapView: { layers: { gaps: true } },
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Filters",
      body: "The filter button narrows the roads by ward, ranking (top 10 or 20), watch list, traffic count, collisions, lane type and crash years. Active filters show as chips you can remove.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Zoom and reset",
      body: "Plus and minus zoom (pinch and the mouse wheel work too). Reset view clears filters, the selected road and the ward focus.",
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Tap a segment or a ward",
      body: "Tap a road for its card (V/C, crashes, ranks, View details, Compare). Tap inside a ward for its counts and rankings.",
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "Pick a ranking",
      body: "The Ranking button switches between Collisions, V/C ratio and Combined, each with a one-line explanation.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Pick a ward",
      body: "The Ward button picks any of the eight wards or Citywide. A segment on a ward border is ranked in every ward it touches. The data chip says which data is in use.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Sort",
      body: "Sort changes the order and direction, never anyone’s rank. Show status labels is here too.",
    },
    {
      route: "/ranks",
      target: "ranks-export",
      title: "Search and download",
      body: "Search narrows the list by road name. Download saves the list as a PDF, or the ward, all wards or citywide as an Excel workbook.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Rows, ties and status pills",
      body: "Ties share a rank and show “(tie)”. Each row has a status pill: Over capacity, Watch list or Room to spare. Tap the row for its road page, or the arrow to expand it here.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Your last ward and ranking",
      body: "Rankings and the map reopen on the ward and ranking type you last viewed, on this device and in your account when signed in.",
    },
    {
      route: "/ranks",
      target: "ranks-glance",
      title: "At a glance",
      body: "The At a glance button next to the filters opens a summary of the ward or Citywide list selected.",
    },
    {
      route: "/glance",
      target: "glance-page",
      title: "Ward at a glance",
      body: "Ranked roads, over capacity, the watch list, the #1 road on the current list and segments with no traffic count yet. Tap any row to open it, pick another ward at the top, or go back to Rankings.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Status labels",
      body: "Sort has a Show status labels switch: it turns the Over capacity, Watch list and Room to spare labels on the rows on or off together. The app remembers your choice.",
    },
    {
      route: "/ranks",
      target: "ranks-pdf",
      title: "Save as PDF",
      body: "Save the ward and ranking showing as a PDF: rank, road, from → to, V/C, crashes, combined score and status, with ties marked and Page X of Y.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Moved since the last update",
      body: "After new data or Restore original rankings, cards show ↑ or ↓ with how many places a road moved, or New. Tap one for What changed, or use Hide changes.",
    },
    {
      route: "/road",
      params: overRoad,
      target: "road-now",
      title: "V/C explained",
      body: (ctx) =>
        `V/C is a road’s highest traffic count divided by its ACOG capacity. Under 1.0 means room to spare; 1.0 or more is over capacity. ${overText(ctx)}`,
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-ranks",
      title: "The combined score and ranks",
      body: (ctx) =>
        `Combined = V/C rank + collision rank, lowest first, and ties share a rank. ${topText(ctx)} Ranks show citywide and in each ward the road touches.`,
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "Counts and capacity by year",
      body: `Each count year’s own count and V/C, with the dashed ${watchLineLabel} watch line and the solid 1.0 over-capacity line. The rankings use the highest count.`,
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-crashes",
      title: "Crashes on this road",
      body: "Crashes per year, the top police-recorded crash reasons, and How crashes happen for this road. Show on map and Share are at the top of the page.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-share",
      title: "Share a road",
      body: "Share sends a link that opens Norman Flow straight to this road, even for someone without the app or an account. Phones use the share sheet; computers copy the link.",
    },
    {
      route: "/compare",
      params: (ctx) =>
        ctx.topCombinedId && ctx.overCapacityId
          ? { a: ctx.topCombinedId, b: ctx.overCapacityId }
          : undefined,
      target: "road-compare",
      title: "Compare two roads",
      body: "Open one road, then another: “Compare with …” puts the two side by side, with one line on why one ranks higher. “Compare…” lets you search.",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: (ctx) =>
        `Roads at V/C ${watchLineLabel} and up (${ctx.watchList} right now), with over capacity marked by a red pill.`,
    },
    {
      route: "/about/findings",
      target: "findings-list",
      title: "Key findings",
      body: "Menu → Findings → Key findings: the over-capacity road, the watch list, the #1 road citywide and the top road in each ward, each linking to its page.",
    },
    {
      route: "/about/yearly",
      target: "yearly-top",
      title: "Year by year",
      body: "Each count year ranked on its own counts and crashes, with a year picker for its top 20. It’s for comparing years only.",
    },
    {
      route: "/about/score",
      target: "score-steps",
      title: "How a score is calculated",
      body: "Five steps from traffic counts and crashes to a combined score.",
    },
    {
      route: "/about/score",
      target: "score-example",
      title: "A real example",
      body: "The worked example uses the loaded rankings for the ward you pick, showing each rank and the score.",
    },
    {
      route: "/about/crashes",
      target: "crashes-cleaning",
      title: "Crash data",
      body: (ctx) =>
        ctx.cleaning
          ? `From ${n(ctx.cleaning.raw)} police crash reports to ${n(ctx.cleaning.placed)} placed on a road segment (${ctx.cleaning.percent}%), with tabs by segment, ward and year.`
          : "How police crash reports were placed on the segments, with tabs by segment, ward and year.",
    },
    {
      route: "/about/patterns",
      target: "patterns-filters",
      title: "How crashes happen",
      body: "Police-recorded reasons, time of day, day of week, month and season, intersection or along the road, and the trend by year, citywide or by ward. Every chart has a table view.",
    },
    {
      route: "/about/reasons",
      target: "reasons-list",
      title: "Crash reasons",
      body: "Every police-recorded reason, exactly as written on the reports, with search and ward and year filters.",
    },
    {
      route: "/about/strengths",
      target: "strengths-list",
      title: "What’s strong and what’s missing",
      body: "Where the data is solid, the gaps to know about, and what we recommend.",
    },
    {
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "Recommendations",
      body: (ctx) =>
        ctx.recommendations
          .map((r, i) => `${i + 1}. ${r.title}. Based on: ${r.basedOn}`)
          .join("\n"),
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "The chatbot",
      body: "Tap Questions for common questions, or ask about a road, ward or method. Roads in an answer link to their page, Rankings and the map. New chat starts over. While you type on a phone, the tab bar hides so the box sits right above the keyboard.",
    },
    {
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "Chats lists past conversations, newest first, titled by their first question. Rename or delete one (it asks first), or Delete all chats. Signed in, they sync to your account; guests keep them for this visit.",
    },
    {
      route: "/about/glossary",
      target: "glossary-search",
      title: "Glossary",
      body: "Every term in plain English, A to Z. Search, filter by topic, or jump with the letter bar.",
    },
    {
      route: "/about/sources",
      target: "sources-list",
      title: "Sources",
      body: "Every data source behind the map and the rankings, where it came from and how we used it.",
    },
    {
      route: "/about/timeline",
      target: "timeline-list",
      title: "Timeline and lessons learned",
      body: "How the project went, and what we learned along the way.",
    },
    {
      route: "/menu",
      target: "menu-resources",
      title: "Data",
      body: "Menu → Data: Data in this analysis, Sources, Downloads and the City maps. The Glossary and ACOG capacities are in Menu → How it works.",
    },
    {
      route: "/about/excel",
      target: "excel-tool",
      title: "The Excel tool",
      body: "Open it on the web or download it; updating needs Excel on a computer. The Excel walkthrough video shows importing the data and updating the rankings.",
    },
    {
      route: "/about/colab",
      target: "colab-steps",
      title: "Google Colab",
      body: "The steps we used to build the rankings, maps and files from the City’s data, with the files used in those steps. The City doesn’t need it.",
    },
    {
      route: "/about/downloads",
      target: "downloads-tools",
      title: "Downloads",
      body: "The City count files, our rankings file, the segment map for Google Earth and My Maps, and the tools.",
    },
    {
      route: "/menu",
      target: "menu-list",
      title: "The Menu",
      body: "One list; each row opens its own page: Findings, How it works, Crashes, Data, Update data, Recommendations, Settings, Help, About and Account. Search finds anything inside them.",
    },
    {
      route: "/section/update",
      target: "menu-update",
      title: "Update data",
      body: "Add new data & re-rank (with a preview first), What changed last update and Data files, then Saved versions, then Start over with Restore original rankings.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Upload new data",
      body: "Choose the results from the Excel tool or Colab, see a preview of what changes, then confirm. Restore original rankings goes back to the FY26 data and offers to save first.",
    },
    {
      route: "/section/update",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings under a name; load, rename, download or delete a version; open a saved file. Signed in, versions sync across devices.",
    },
    {
      route: "/section/settings",
      target: "menu-appearance",
      title: "Settings",
      body: "Appearance first: App color, Font (Default or Easy-read) and Text size, each with a preview. Then Dark mode, Bold text, Colorblind colors and Reset. Presenting mode is last.",
    },
    {
      route: "/menu",
      target: "menu-presenting",
      title: "Presenting mode",
      body: "For big screens and projectors: larger text and map lines, fewer small controls, and the screen stays on. Switch it from the Presenting tile at the top of the Menu, or at the bottom of Settings.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account page",
      body: "From your initials, the “Signed in as” line in the Menu or Menu → Account: optional name, username (unique, checked as you type), email, Change password (current password first), Sign out, and the red Delete account at the bottom.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Sign out and delete account",
      body: "Sign out asks once. Delete account asks twice; only the red Delete account button deletes it.",
    },
    {
      route: "/",
      target: "home-help",
      title: "Help and the tours",
      body: "The ? button at the top of every main screen reopens all three tours (also the Tours tile at the top of the Menu); Resume tour in Menu → Help picks up where you stopped.",
    },
  ];
}

export const tourSteps: Record<TourMode, readonly TourStep[]> = {
  short: [
    {
      route: "/",
      target: "home-map",
      title: "Start on Home",
      body: "Tap the Norman map card for the full map. The three cards show the key numbers; At a glance sums up a ward, and More about this data opens the data cards.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Find the rankings you need",
      body: "Pick a ranking and a ward or Citywide. At a glance sums up the list. Tap a row for details; download a PDF or Excel workbook.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Explore Norman’s roads",
      body: "Search for a road or ward and select a segment on the map. The button at the top right switches between Map and Satellite. Data layers adds rankings, crash hotspots and ward focus.",
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "Ask about the analysis",
      body: "Try a suggested question or ask which segment ranks first in a ward. Basic answers stay available when AI is offline. Chats keeps your past conversations.",
    },
    {
      route: "/menu",
      target: "menu-data",
      title: "Update the results",
      body: "Run the Excel tool or Colab, then Menu → Update data → Add new data & re-rank. The tiles at the top switch Presenting and Dark mode and open the tours.",
    },
  ],
  detailed: detailedSteps(),
  presentation: presentationSteps(),
};

export function getTourStep(tour: ActiveTour | null) {
  return tour ? tourSteps[tour.mode][tour.step] : undefined;
}

export const stepText = (text: Text, ctx: TourContext) =>
  typeof text === "function" ? text(ctx) : text;
