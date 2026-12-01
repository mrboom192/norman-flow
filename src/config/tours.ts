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
      body: "Signed in, Home greets you by name. Guests see “Welcome to Norman Flow”.",
    },
    {
      route: "/",
      title: "Install it as an app",
      body: "Add Norman Flow to your home screen or desktop from the Install banner or Menu → Help → Install app. It opens full screen and works offline.",
    },
    {
      route: "/",
      title: "Offline",
      body: "Without internet, rankings and road pages keep working with the data already loaded. Signing in and map streets wait until you’re back online.",
    },
    {
      route: "/",
      target: "home-account",
      title: "Sign in, or use it as a guest",
      body: "Use the account button at the top right to sign in or create an account. Everything works as a guest; an account keeps your saved versions and chats on every device.",
    },
    {
      route: "/",
      target: "home-data",
      title: "Home",
      body: (ctx) =>
        `${n(ctx.ranked)} ranked roads, ${ctx.overCapacity.length} over capacity and ${ctx.watchList} on the watch list. Tap a card for its list.`,
    },
    {
      route: "/",
      target: "home-wards",
      title: "Rankings by ward",
      body: "Tap a ward to open its Combined ranking.",
    },
    {
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "See what went into the rankings: segments, wards, traffic counts, collisions and road types. Tap a card to learn more.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "The map",
      body: "Zoom in and tap a road to see its numbers. Data layers and Filters change what the map shows.",
      mapView: { layers: { combined: true } },
    },
    {
      route: "/road",
      params: overRoad,
      target: "road-now",
      title: "V/C explained",
      body: (ctx) =>
        `V/C is a road’s highest traffic count divided by its capacity; 1.0 or more is over capacity. ${overText(ctx)}`,
    },
    {
      route: "/data/collisions",
      target: "data-source",
      title: "Collisions explained",
      body: "Collisions are police crash reports on the segment. A crash at an intersection counts for both roads.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-ranks",
      title: "The combined score",
      body: (ctx) =>
        `Combined = V/C rank + collision rank, lowest first. ${topText(ctx)}`,
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "The Rankings screen",
      body: "Pick a ranking and a ward or Citywide, then sort, search or download the list. Each row says whether the road is over capacity, on the watch list or has room to spare.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Your last ward and ranking",
      body: "Rankings and the map reopen on the ward and ranking you last viewed.",
    },
    {
      route: "/ranks",
      target: "ranks-glance",
      title: "At a glance",
      body: "At a glance sums up the ward or Citywide list you picked.",
    },
    {
      route: "/glance",
      target: "glance-page",
      title: "Ward at a glance",
      body: "See the ranked roads, over-capacity roads, watch list and #1 road for a ward. Tap a row to open it, or pick another ward at the top.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Status labels",
      body: "Turn the status labels on the rows on or off with Show status labels in Sort.",
    },
    {
      route: "/ranks",
      target: "ranks-pdf",
      title: "Save as PDF",
      body: "Save the list you’re looking at as a PDF to print or share.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Moved since the last update",
      body: "After an update, arrows show how many places each road moved. Tap one to see what changed.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "A road’s detail page",
      body: "Everything about one road: its counts, capacity, V/C, crashes and ranks, and how they changed over the years.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-share",
      title: "Share a road",
      body: "Share sends a link that opens straight to this road. Anyone can open it, no account needed.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-pin",
      title: "Pin to Home",
      body: "Pin a road or a ward’s rankings to For you at the bottom of Home. Your last three road pages show there too.",
    },
    {
      route: "/compare",
      params: (ctx) =>
        ctx.topCombinedId && ctx.overCapacityId
          ? { a: ctx.topCombinedId, b: ctx.overCapacityId }
          : undefined,
      target: "road-compare",
      title: "Compare two roads",
      body: "Put two roads side by side to see why one ranks higher. Compare offers the last road you opened, or lets you search.",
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
      body: "The main results in one place: the over-capacity road, the watch list, the #1 road citywide and the top road in each ward.",
    },
    {
      route: "/about/yearly",
      target: "yearly-top",
      title: "Year by year",
      body: "See the top roads in each count year to compare years. It doesn’t change the main rankings.",
    },
    {
      route: "/about/score",
      target: "score-example",
      title: "How a score is calculated",
      body: "Follow the five steps from counts and crashes to a score, with a real example.",
    },
    {
      route: "/about/patterns",
      target: "patterns-filters",
      title: "Crash data, How crashes happen and Crash reasons",
      body: "See police-recorded crash details by time, day, month and place on the road. They show what was recorded, not why crashes happened.",
    },
    {
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "What’s strong, what’s missing, and recommendations",
      body: (ctx) =>
        `What we recommend: ${ctx.recommendations.map((r) => r.title).join("; ")}.`,
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "The chatbot",
      body: "Ask about a road, a ward or how the rankings work. Roads in an answer open in Rankings or on the map.",
    },
    {
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "Chats keeps your past conversations. Signed in, they’re saved to your account.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Search",
      body: "Search for a street or ward. If you misspell it, Did you mean… suggests the closest roads.",
    },
    {
      route: "/about/glossary",
      target: "glossary-search",
      title: "Glossary, Sources and Timeline",
      body: "Look up any term in the Glossary, see every data source, and read how the project went.",
    },
    {
      route: "/about/excel",
      target: "excel-tool",
      title: "Excel tool and Colab",
      body: "Rerun the rankings with the Excel tool (on a computer) or Google Colab, both in Menu → Update data.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Updating the data",
      body: "Add new results, check the preview, then confirm. Restore original rankings takes you back to the FY26 data.",
    },
    {
      route: "/menu",
      target: "menu-list",
      title: "The Menu",
      body: "Switch Dark mode, start a tour, or open any section from the list.",
    },
    {
      route: "/section/update",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings to come back to later, or open a saved file.",
    },
    {
      route: "/section/settings",
      target: "menu-appearance",
      title: "Settings",
      body: "Change the app color, font and text size, or turn on Dark mode, Bold text or colorblind-friendly colors.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account",
      body: "Change your name, username, email or password, or sign out.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Sign out and delete account",
      body: "Sign out asks you to confirm. Delete account asks twice before anything is deleted.",
    },
    {
      route: "/",
      target: "home-help",
      title: "That’s the tour",
      body: "Take any tour again with the ? button at the top of the screen.",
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
        `Norman Flow ranks Norman’s ${n(ctx.segments)} road segments ward by ward for traffic load (V/C) and crashes.`,
    },
    {
      route: "/",
      target: "home-greeting",
      title: "Your greeting",
      body: "Signed in, Home greets you by name. Guests see “Welcome to Norman Flow”.",
    },
    {
      route: "/",
      target: "home-account",
      title: "Help and account buttons",
      body: "The ? button opens the tours. The account button signs you in or opens your account.",
    },
    {
      route: "/",
      title: "Install it as an app",
      body: "Add Norman Flow to your home screen or desktop from the Install banner or Menu → Help → Install app. It opens full screen and works offline.",
    },
    {
      route: "/",
      title: "Offline",
      body: "Without internet, rankings and road pages keep working with the data already loaded. Signing in and map streets wait until you’re back online.",
    },
    {
      route: "/",
      target: "home-map",
      title: "The map card",
      body: "A quick look at Norman’s roads and wards. Tap it to open the full map.",
    },
    {
      route: "/",
      target: "home-glance",
      title: "At a glance and More about this data",
      body: "At a glance sums up a ward. More about this data explains what went into the rankings.",
    },
    {
      route: "/",
      target: "home-wards",
      title: "Rankings by ward",
      body: "Tap a ward to open its Combined ranking.",
    },
    {
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "Tap a card to learn about each part of the data.",
    },
    {
      route: "/data/segments",
      target: "data-source",
      title: "A data page",
      body: "Where this data came from and how we used it, with the files to download.",
    },
    {
      route: "/data/collisions",
      target: "data-source",
      title: "Collisions explained",
      body: "Collisions are police crash reports on the segment. A crash at an intersection counts for both roads.",
    },
    {
      route: "/data/capacity",
      target: "data-source",
      title: "Capacity (LOS E)",
      body: "Capacity is how many vehicles a day a road is built to carry, from ACOG’s table by lane type.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Find a road or ward",
      body: "Search for a street or ward. If you misspell it, Did you mean… suggests the closest roads, and Browse all roads lists them all.",
    },
    {
      route: "/search",
      target: "map-modes",
      title: "Basemap",
      body: "Switch between the street map and satellite view.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Data layers",
      body: "Choose what the map shows: rankings, crash hotspots, data gaps, road segments and wards.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Ward names and ward colors",
      body: "Turn Ward names and Ward colors on or off. You can also change the color strength and border for all wards or just one.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Ward focus",
      body: "Pick a ward to zoom to it and see its top 5 roads.",
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Heat layers for the rankings",
      body: "Color the ranked roads by Combined ranking, V/C ratio or Collisions, one at a time.",
      mapView: { layers: { combined: true } },
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Crash hotspots",
      body: "See where crashes happen most, by year, with the top crash segments numbered.",
      mapView: { layers: { hotspots: true } },
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Data gaps",
      body: "See which roads can’t be ranked yet: no traffic count, or collector roads the City left out.",
      mapView: { layers: { gaps: true } },
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Filters",
      body: "Narrow the map to the roads you care about: by ward, top 10 or 20, watch list, lane type and more.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Zoom and reset",
      body: "Zoom with plus and minus, or pinch. Reset view starts the map over.",
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Tap a segment or a ward",
      body: "Tap a road to see its numbers, or tap inside a ward for its summary.",
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "Pick a ranking",
      body: "Switch between Collisions, V/C ratio and Combined.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Pick a ward",
      body: "Pick one of the eight wards or Citywide. A road on a ward border is ranked in each ward it touches.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Sort",
      body: "Change the order of the list. Sorting never changes a road’s rank.",
    },
    {
      route: "/ranks",
      target: "ranks-export",
      title: "Search and download",
      body: "Search for a road in the list, or download it as a PDF or Excel workbook.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Rows and ties",
      body: "Tap a row for the road’s page, or the arrow for a quick look. Roads with the same score share a rank.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Your last ward and ranking",
      body: "Rankings and the map reopen on the ward and ranking you last viewed.",
    },
    {
      route: "/ranks",
      target: "ranks-glance",
      title: "At a glance",
      body: "At a glance sums up the ward or Citywide list you picked.",
    },
    {
      route: "/glance",
      target: "glance-page",
      title: "Ward at a glance",
      body: "See the ranked roads, over-capacity roads, watch list and #1 road for a ward. Tap a row to open it, or pick another ward at the top.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Status labels",
      body: "Turn the status labels on the rows on or off with Show status labels in Sort.",
    },
    {
      route: "/ranks",
      target: "ranks-pdf",
      title: "Save as PDF",
      body: "Save the list you’re looking at as a PDF to print or share.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Moved since the last update",
      body: "After an update, arrows show how many places each road moved. Tap one to see what changed.",
    },
    {
      route: "/road",
      params: overRoad,
      target: "road-now",
      title: "V/C explained",
      body: (ctx) =>
        `V/C is a road’s highest traffic count divided by its capacity; 1.0 or more is over capacity. ${overText(ctx)}`,
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-ranks",
      title: "The combined score and ranks",
      body: (ctx) =>
        `Combined = V/C rank + collision rank, lowest first. ${topText(ctx)}`,
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "Counts and capacity by year",
      body: `See the road’s V/C in each count year against the ${watchLineLabel} watch line. The rankings use its highest count.`,
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-crashes",
      title: "Crashes on this road",
      body: "See this road’s crashes per year and the most common police-recorded reasons.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-share",
      title: "Share a road",
      body: "Share sends a link that opens straight to this road. Anyone can open it, no account needed.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-pin",
      title: "Pin to Home",
      body: "Pin a road or a ward’s rankings to For you at the bottom of Home. Your last three road pages show there too.",
    },
    {
      route: "/compare",
      params: (ctx) =>
        ctx.topCombinedId && ctx.overCapacityId
          ? { a: ctx.topCombinedId, b: ctx.overCapacityId }
          : undefined,
      target: "road-compare",
      title: "Compare two roads",
      body: "Put two roads side by side to see why one ranks higher. Compare offers the last road you opened, or lets you search.",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: (ctx) =>
        `Roads at V/C ${watchLineLabel} and up: ${ctx.watchList} right now.`,
    },
    {
      route: "/about/findings",
      target: "findings-list",
      title: "Key findings",
      body: "The main results in one place: the over-capacity road, the watch list, the #1 road citywide and the top road in each ward.",
    },
    {
      route: "/about/yearly",
      target: "yearly-top",
      title: "Year by year",
      body: "Pick a count year to see its top 20. It’s for comparing years only.",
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
      body: "Pick a ward to see a real example of each rank and the score.",
    },
    {
      route: "/about/crashes",
      target: "crashes-cleaning",
      title: "Crash data",
      body: (ctx) =>
        ctx.cleaning
          ? `${n(ctx.cleaning.placed)} of ${n(ctx.cleaning.raw)} police crash reports were placed on a road segment. See them by segment, ward and year.`
          : "See police crash reports by segment, ward and year.",
    },
    {
      route: "/about/patterns",
      target: "patterns-filters",
      title: "How crashes happen",
      body: "See when and where crashes were recorded: time of day, day, month, and at an intersection or along the road.",
    },
    {
      route: "/about/reasons",
      target: "reasons-list",
      title: "Crash reasons",
      body: "Every police-recorded crash reason, with search and ward and year filters.",
    },
    {
      route: "/about/strengths",
      target: "strengths-list",
      title: "What’s strong and what’s missing",
      body: "Where the data is solid and the gaps to know about.",
    },
    {
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "Recommendations",
      body: (ctx) =>
        `What we recommend: ${ctx.recommendations.map((r) => r.title).join("; ")}.`,
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "The chatbot",
      body: "Ask about a road, a ward or how the rankings work, or tap Questions for ideas. Roads in an answer open in Rankings or on the map.",
    },
    {
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "Find past conversations, rename or delete them. Signed in, they’re saved to your account.",
    },
    {
      route: "/about/glossary",
      target: "glossary-search",
      title: "Glossary",
      body: "Look up any term in plain English.",
    },
    {
      route: "/about/sources",
      target: "sources-list",
      title: "Sources",
      body: "Where each data source came from and how we used it.",
    },
    {
      route: "/about/timeline",
      target: "timeline-list",
      title: "Timeline and lessons learned",
      body: "How the project went and what we learned.",
    },
    {
      route: "/menu",
      target: "menu-resources",
      title: "Data",
      body: "Find the data sources, downloads and City maps in Menu → Data.",
    },
    {
      route: "/about/excel",
      target: "excel-tool",
      title: "The Excel tool",
      body: "Download the Excel tool to rerun the rankings on a computer. The video shows how.",
    },
    {
      route: "/about/colab",
      target: "colab-steps",
      title: "Google Colab",
      body: "The steps to rebuild the rankings from the City’s data in Google Colab.",
    },
    {
      route: "/about/downloads",
      target: "downloads-tools",
      title: "Downloads",
      body: "Download the City count files, our rankings and the segment map.",
    },
    {
      route: "/menu",
      target: "menu-list",
      title: "The Menu",
      body: "Open any section from the list, or search to find anything.",
    },
    {
      route: "/section/update",
      target: "menu-update",
      title: "Update data",
      body: "Add new data, save versions, or go back to the original rankings.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Upload new data",
      body: "Choose the results from the Excel tool or Colab, check the preview, then confirm.",
    },
    {
      route: "/section/update",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings under a name and open them again later.",
    },
    {
      route: "/section/settings",
      target: "menu-appearance",
      title: "Settings",
      body: "Change the app color, font and text size, or turn on Dark mode, Bold text or colorblind-friendly colors.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account page",
      body: "Change your name, username, email or password, or sign out.",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Sign out and delete account",
      body: "Sign out asks you to confirm. Delete account asks twice before anything is deleted.",
    },
    {
      route: "/",
      target: "home-help",
      title: "Help and the tours",
      body: "Take any tour again with the ? button. Resume tour in Menu → Help picks up where you stopped.",
    },
  ];
}

export const tourSteps: Record<TourMode, readonly TourStep[]> = {
  short: [
    {
      route: "/",
      target: "home-map",
      title: "Start on Home",
      body: "Tap the map for the full map. The three cards show the key numbers.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Find the rankings you need",
      body: "Pick a ranking and a ward, then tap a row for details.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Explore Norman’s roads",
      body: "Search for a road or ward and tap it on the map. Data layers changes what the map shows.",
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "Ask about the analysis",
      body: "Try a suggested question, or ask which road ranks first in a ward.",
    },
    {
      route: "/menu",
      target: "menu-data",
      title: "Update the results",
      body: "Rerun the Excel tool or Colab, then add the results in Menu → Update data.",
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
