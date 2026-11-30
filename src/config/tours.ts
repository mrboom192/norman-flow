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
        `Norman Flow ranks Norman’s ${n(ctx.segments)} road segments ward by ward for traffic load (V/C) and crashes, so the City can see which roads to review first. The Norman map card opens the full map when tapped.`,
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
      body: "The account button at the top right of every main screen opens Sign in or Create account (a username or email and a password; Forgot password? is on the sign-in screen). Signed in, it shows your initials. An account keeps saved versions across devices; everything else works as a guest.",
    },
    {
      route: "/",
      target: "home-data",
      title: "Home",
      body: (ctx) =>
        `Three key cards: ${n(ctx.ranked)} ranked roads, ${ctx.overCapacity.length} over capacity and ${ctx.watchList} on the watch list. Tap one to open its list. Below them, At a glance sums up a ward or Citywide, and More about this data opens the data cards. The banner above says which data is in use.`,
    },
    {
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "Menu → About this analysis → Data in this analysis (or Home’s More about this data): road segments, wards, lane checks, traffic counts, collisions and road types, counted from the loaded data. Each card opens its data page.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "The map",
      body: "The full-screen map: zoom, tap a segment for its card, and use Data layers and Filters. On the Ward boundaries card, Ward names and Ward colors turn on and off. Heat layers color the ranked roads, and the legend explains segment lengths and colors.",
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
      body: "Open one road, then tap another on the map or a ranking card: “Compare with …” names the road you opened before and puts the two side by side (V/C and status, traffic, capacity, lanes, police-recorded crashes, ranks and a crash trend), with one line on why one ranks higher. With no earlier road, “Compare…” lets you search for one.",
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
      body: "Menu → About this analysis → Key findings: the over-capacity road, the watch list, the #1 road citywide and the top road in each ward, each linking to its page.",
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
      body: "What police recorded on the reports: police-recorded reasons, time of day, day of week, month, intersection or along the road, and the trend by year. They describe what was reported, not why it happened.",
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
      route: "/search",
      target: "map-search",
      title: "Search",
      body: "Misspell a street and “Did you mean…?” suggests the closest roads. A street that isn’t one of ours says “No street found”, with Browse all roads.",
    },
    {
      route: "/about/glossary",
      target: "glossary-search",
      title: "Glossary, Sources and Timeline",
      body: "Every term A to Z, every data source, and the timeline with lessons learned, all under Menu → About this analysis.",
    },
    {
      route: "/about/excel",
      target: "excel-tool",
      title: "Resources",
      body: "The Excel tool (open or download; updating needs Excel on a computer) with the Excel walkthrough video, Google Colab (how the work was built), downloads, and the segment map for Google Earth and My Maps.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Updating the data",
      body: "Upload new count and crash results, preview what changes, then confirm. Restore original rankings goes back to the FY26 data, and offers to save a version first.",
    },
    {
      route: "/menu",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings, open a saved file, and sync versions to your account when signed in.",
    },
    {
      route: "/menu",
      target: "menu-appearance",
      title: "Settings",
      body: "Menu → Settings starts with Appearance: dropdowns for App color, Font (Default or Easy-read) and Text size. Then Dark mode, Bold text, Colorblind-friendly colors and Reset appearance; Presenting mode is at the bottom.",
    },
    {
      route: "/menu",
      target: "menu-presenting",
      title: "Presenting mode",
      body: "For big screens and projectors: larger text and map lines, fewer small controls, and the screen stays on. Switch it at the bottom of Settings or from the Menu header.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account",
      body: "The account page (your initials, Menu → Account, or “Signed in as…” in the account sheet): change your username (checked as you type), your email (confirmed by email) and your password, add an optional first and last name for the greeting, see your saved versions, and sign out. Your saved versions stay in your account.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Sign out and delete account",
      body: "Sign out asks “Sign out now?” first. Delete account asks twice: “You are about to delete your account.” (Continue), then “Are you sure…? This cannot be undone.” Only the red Delete account button in the second question deletes it.",
    },
    {
      route: "/",
      target: "home-help",
      title: "That’s the tour",
      body: "The ? button at the top of every main screen opens all three tours again (also Menu → Help → Replay tutorial).",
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
        `Norman Flow ranks Norman’s ${n(ctx.segments)} road segments ward by ward for traffic load (V/C) and crashes. Home’s three key cards count the loaded data: ${n(ctx.ranked)} ranked roads, ${ctx.overCapacity.length} over capacity and ${ctx.watchList} on the watch list. Tap any card to open that list.`,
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
      body: "The Norman map card shows the study roads and ward boundaries, centered on the city, with the segment-length legend at the bottom. Dragging over it scrolls the page; tap the map or the expand button for the full map, where it pans and zooms. The layers button opens Data layers.",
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
      body: "Also in Menu → About this analysis. Which data is loaded and when it was updated. Each card opens a page about road segments, wards, lane checks, traffic counts, collisions or road types. Traffic count coverage, Analysis review and Crash reasons are below the cards.",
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
      body: "The layers button opens Data layers: turn each layer on or off, open a layer for its opacity and thickness, and use Reorder to change which draws on top.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Ward names and ward colors",
      body: "On the Ward boundaries card, Ward names turns the “Ward 1” to “Ward 8” labels on or off, and Ward colors turns the shading on or off. Boundaries and roads stay. Labels also shrink or hide when you zoom far out.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Ward focus",
      body: "Open Ward boundaries and pick a ward under Ward focus: the map zooms to it, fades the others and lists its top 5 for the topmost ranking layer.",
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Heat layers for the rankings",
      body: "Combined ranking, V/C ratio and Collisions color the ranked roads; a dark outline and a label mark over capacity. The legend explains every color.",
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
      body: "Tap a road for a card with its wards, V/C, crashes and ranks, View details for its road page, and Compare with the last road you opened. Tap inside a ward for its counts and a shortcut to its rankings. The segment length legend explains the road colors.",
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
      body: "Sort changes the display order (final rank, V/C, collisions, road name, traffic, lanes or combined score) and direction without changing anyone’s rank. A dot marks a changed setting; each sheet has Reset.",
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
      body: "Open one road, then tap another on the map or a ranking card: “Compare with …” names the road you opened before and puts the two side by side (V/C and status, traffic, capacity, lanes, police-recorded crashes, ranks and a crash trend), with one line on why one ranks higher. With no earlier road, “Compare…” lets you search for one.",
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
      body: "Menu → About this analysis → Key findings: the over-capacity road, the watch list, the #1 road citywide and the top road in each ward, each linking to its page.",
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
      body: "Tap Questions for common questions, or ask about a road, ward or method. Roads in an answer link to their page, Rankings and the map. New chat starts over.",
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
      title: "Resources",
      body: "The Excel tool, ACOG capacities, Google Colab, downloads and the City maps.",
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
      target: "menu-data",
      title: "Data in the Menu",
      body: "Add new data & re-rank, the files in use, What changed last update, Restore original rankings and analysis settings.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Upload new data",
      body: "Choose the results from the Excel tool or Colab, see a preview of what changes, then confirm. Restore original rankings goes back to the FY26 data and offers to save first.",
    },
    {
      route: "/menu",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings under a name; load, rename, download or delete a version; open a saved file. Signed in, versions sync across devices.",
    },
    {
      route: "/menu",
      target: "menu-appearance",
      title: "Settings",
      body: "Menu → Settings. Appearance comes first, with three dropdowns: App color (11 colors, Navy first), Font (Default, or Easy-read: Atkinson Hyperlegible with a little more space) and Text size. Each opens a preview and the choices. Below: Dark mode, Bold text, Colorblind-friendly colors and Reset appearance. Presenting mode is at the very bottom.",
    },
    {
      route: "/menu",
      target: "menu-presenting",
      title: "Presenting mode",
      body: "For big screens and projectors: larger text and map lines, fewer small controls, and the screen stays on. Switch it at the bottom of Settings or from the Menu header.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account page",
      body: "Open it from your initials, Menu → Account or the “Signed in as…” row at the top of the account sheet: username (changeable, checked as you type; no two accounts share one), email (changeable; we send a confirmation link), optional first and last name (only for your greeting and initials), Change password or Reset password by email, your saved versions, Sign out and Delete account.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Sign out and delete account",
      body: "Sign out asks “Sign out now?” first. Delete account asks twice: “You are about to delete your account.” (Continue), then “Are you sure…? This cannot be undone.” Only the red Delete account button in the second question deletes it.",
    },
    {
      route: "/",
      target: "home-help",
      title: "Help and the tours",
      body: "The ? button at the top of every main screen reopens all three tours (also Menu → Help → Replay tutorial); Resume tour in Menu → Help picks up where you stopped.",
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
      body: "Use the Ward button to choose a ward or Citywide, and the Ranking button to switch between Collisions, V/C ratio and Combined. At a glance sums up the list. Open a road row for its details, or use the download button for a PDF or an Excel workbook.",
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
      body: "Try a suggested question or ask which segment ranks first in a ward. Basic answers stay available when AI is offline.",
    },
    {
      route: "/menu",
      target: "menu-data",
      title: "Update the results",
      body: "Run the Norman Flow Excel tool or Colab notebook, then use Add new data & re-rank to import its results. Files, Settings (app color, font, text size, presenting mode) and Replay tutorial are here in Menu.",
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
