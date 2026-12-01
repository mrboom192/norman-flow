import type { Href } from "expo-router";
import type { MapLayer } from "../analysis/mapLayers";
import { joinList, type TourContext } from "../analysis/tourContext";
import type { TourTargetId } from "../components/tourTargets";

export type TourMode = "short" | "detailed" | "presentation" | "admin";
export type ActiveTour = { mode: TourMode; step: number };

export const tourNames: Record<TourMode, string> = {
  short: "Short tour",
  detailed: "Detailed tour",
  presentation: "Presentation tour",
  admin: "Admin tour",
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
  /**
   * Shown only to signed-in people ("account": chats saved to the account,
   * the account page) or only to City admins ("admin").
   */
  needs?: "account" | "admin";
};

/** Who's taking the tour: decides which steps show. */
export type TourAccess = { signedIn: boolean; admin: boolean };
export const guestAccess: TourAccess = { signedIn: false, admin: false };

const n = (x: number) => x.toLocaleString("en-US");
/** A road page for the citywide #1 combined segment. */
const topRoad = (ctx: TourContext) =>
  ctx.topCombinedId ? { id: ctx.topCombinedId } : undefined;
const overText = (ctx: TourContext) =>
  ctx.overCapacity.length === 1
    ? `${ctx.overCapacity[0]} is the only road over capacity.`
    : ctx.overCapacity.length
      ? `${ctx.overCapacity.length} roads are over capacity: ${joinList(ctx.overCapacity)}.`
      : "No road is over capacity right now.";
const topText = (ctx: TourContext) =>
  ctx.topCombined.length
    ? `Across all wards, ${joinList(ctx.topCombined)} ${ctx.topCombined.length === 1 ? "is" : "share"} #1.`
    : "";


// The Glossary step that replaces the one-term-at-a-time steps.
const glossaryStep: TourStep = {
  route: "/about/glossary",
  target: "glossary-search",
  title: "The Glossary",
  body: "Not sure what V/C, LOS E, collisions or the combined score mean? The Glossary explains every term in plain words.",
};

/**
 * The presentation tour, one screen at a time in the order a person uses the
 * app: Home, Rankings, a road's page, the map, the Menu's pages (in Menu
 * order), the Chatbot, then account and Settings. Numbers come from the
 * loaded data (TourContext), so they stay in sync.
 */
function presentationSteps(): TourStep[] {
  return [
    {
      route: "/",
      title: "Welcome to Norman Flow",
      body: (ctx) =>
        `Norman Flow ranks Norman’s ${n(ctx.segments)} road segments ward by ward for traffic load (V/C) and crashes. Here’s a quick walk through it.`,
    },
    {
      route: "/",
      target: "home-account",
      title: "Sign in, or use it as a guest",
      body: "Use the account button at the top right to sign in or create an account. Everything works as a guest too.",
    },
    {
      route: "/",
      title: "Install it as an app",
      body: "Add Norman Flow to your home screen or desktop from the Install banner or Menu → Help → Install app. It opens full screen.",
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
      body: "Now on Home. The map card shows Norman’s roads and wards; tap it for the full map.",
    },
    {
      route: "/",
      target: "home-data",
      title: "Ranked roads, over capacity, watch list",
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
      route: "/",
      target: "home-for-you",
      title: "For you",
      body: "Roads and wards you pin, and the last road pages you open, show here.",
    },
    {
      route: "/",
      target: "home-more",
      title: "Data in this analysis",
      body: "More about this data explains what went into the rankings: segments, wards, traffic counts, collisions and road types.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Pick a ward",
      body: "Now on Rankings. Pick one of the eight wards; All wards is last, for reference.",
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "Pick a ranking",
      body: "Switch between V/C ratio, Collisions and Combined.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Sort",
      body: "Change the order of the list. Sorting never changes a road’s rank.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Rows and ties",
      body: "Tap a row for the road’s page. Roads with the same score share a rank.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Status labels",
      body: "Over capacity, Watch list and Room to spare labels sit on each row; turn them off in Sort.",
    },
    {
      route: "/ranks",
      target: "ranks-pdf",
      title: "Save as PDF",
      body: "Save the list you’re looking at as a PDF to print or share.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "A road’s page",
      body: "Open any road to see everything about it: counts, capacity, V/C, crashes and ranks, year by year.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-share",
      title: "Share a road",
      body: "Share sends a link that opens straight to this road. Anyone can open it.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-pin",
      title: "Pin to Home",
      body: "Pin this road to For you on Home, to come back to it quickly.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-compare-button",
      title: "Compare two roads",
      body: "Put this road side by side with another to see why one ranks higher.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-report",
      title: "Report something about this road",
      body: "Send the City a message about this road, with photos if you like. It isn’t for emergencies.",
    },
    {
      route: "/search",
      target: "map-modes",
      title: "Basemap",
      body: "Now on the map. Switch between the street map and satellite view.",
      mapView: { layers: { combined: true } },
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
      title: "Ward focus",
      body: "In Data layers, pick a ward to zoom to it and see its top 5 roads.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Filters",
      body: "Narrow the map to the roads you care about: by ward, top 10 or 20, watch list, lane type and more.",
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Tap a segment",
      body: "Tap a road to see its numbers, or tap inside a ward for its summary.",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: (ctx) =>
        `From the Menu, the Watch list: roads at V/C ${ctx.watchLineLabel} and up, ${ctx.watchList} right now. ${overText(ctx)}`,
    },
    {
      route: "/about/findings",
      target: "findings-list",
      title: "Key findings",
      body: "The top road in each ward first, then the over-capacity road and the watch list.",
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
      route: "/about/crashes",
      target: "crashes-cleaning",
      title: "Crash data, when and where, and reasons",
      body: "Police-recorded crashes by segment, ward and year. When and where crashes happen and Crash reasons sit next to it in Menu → Crashes.",
    },
    {
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "What’s strong, what’s missing, and notes on the data",
      body: (ctx) =>
        `Notes on the data: ${ctx.recommendations.map((r) => r.title).join("; ")}.`,
    },
    glossaryStep,
    {
      route: "/about/sources",
      target: "sources-list",
      title: "Sources and Timeline",
      body: "Every data source and how we used it. The Timeline in Menu → About shows how the project went.",
    },
    {
      route: "/about/excel",
      target: "excel-tool",
      title: "Excel tool and Colab",
      body: "Rerun the rankings with the Excel tool (on a computer) or Google Colab, both in Menu → Update data.",
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "Ask a question",
      body: "Now the Chatbot. Ask about a road, a ward or how the rankings work; roads in an answer open in Rankings or on the map.",
    },
    {
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "Chats keeps your past conversations, saved to your account.",
      needs: "account",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account",
      body: "Change your name, username, email or password. Sign out and Delete account both ask first.",
      needs: "account",
    },
    {
      route: "/section/settings",
      target: "menu-appearance",
      title: "Settings",
      body: "Change the app color, font and text size, or turn on Dark mode, Bold text or colorblind-friendly colors.",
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
 * The detailed tour: the same order as the presentation tour (Home,
 * Rankings, a road's page, the map, the Menu's pages in Menu order, the
 * Chatbot, account and Settings), plus every button, layer and page.
 */
function detailedSteps(): TourStep[] {
  return [
    {
      route: "/",
      title: "Welcome to Norman Flow",
      body: (ctx) =>
        `Norman Flow ranks Norman’s ${n(ctx.segments)} road segments ward by ward for traffic load (V/C) and crashes. This tour covers every screen.`,
    },
    {
      route: "/",
      target: "home-account",
      title: "Help and account buttons",
      body: "The ? button opens the tours. The account button signs you in or opens your account; everything works as a guest too.",
    },
    {
      route: "/",
      title: "Install it as an app",
      body: "Add Norman Flow to your home screen or desktop from the Install banner or Menu → Help → Install app. It opens full screen.",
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
      body: "Now on Home. The map card shows Norman’s roads and wards; tap it for the full map.",
    },
    {
      route: "/",
      target: "home-data",
      title: "Ranked roads, over capacity, watch list",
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
      route: "/",
      target: "home-for-you",
      title: "For you",
      body: "Roads and wards you pin, and the last road pages you open, show here.",
    },
    {
      route: "/",
      target: "home-glance",
      title: "At a glance and More about this data",
      body: "At a glance sums up a ward. More about this data explains what went into the rankings.",
    },
    {
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "Open More about this data: one card for each part of the data. Tap a card to learn more.",
    },
    {
      route: "/data/segments",
      target: "data-source",
      title: "A data page",
      body: "Where this data came from and how we used it, with the files to download.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Pick a ward",
      body: "Now on Rankings. Pick one of the eight wards; a road on a ward border is ranked in each ward it touches.",
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "Pick a ranking",
      body: "Switch between V/C ratio, Collisions and Combined.",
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
      target: "ranks-sort",
      title: "Status labels",
      body: "Over capacity, Watch list and Room to spare labels sit on each row; turn them off in Sort.",
    },
    {
      route: "/ranks",
      target: "ranks-pdf",
      title: "Save as PDF",
      body: "Save the list you’re looking at as a PDF to print or share.",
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
      body: "At a glance sums up the ward you picked.",
    },
    {
      route: "/glance",
      target: "glance-page",
      title: "Ward at a glance",
      body: "The ranked roads, over-capacity roads, watch list and #1 road for a ward. Tap a row to open it, or pick another ward at the top.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "A road’s page",
      body: "Open any road: its counts and capacity by year, against the watch line. The rankings use its highest count.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-ranks",
      title: "The road’s ranks",
      body: (ctx) =>
        `Its rank on each list, in each ward it touches and across all wards. ${topText(ctx)}`,
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-crashes",
      title: "Crashes on this road",
      body: "This road’s police-recorded crashes per year and the most common recorded reasons.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-share",
      title: "Share a road",
      body: "Share sends a link that opens straight to this road. Anyone can open it.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-pin",
      title: "Pin to Home",
      body: "Pin this road to For you on Home, to come back to it quickly.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-compare-button",
      title: "Compare two roads",
      body: "Put this road side by side with another to see why one ranks higher.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-report",
      title: "Report something about this road",
      body: "Send the City a message about this road, with photos if you like. It isn’t for emergencies.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Find a road or ward",
      body: "Now on the map. Search for a street or ward; Did you mean… catches typos and Browse all roads lists them all.",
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
      body: "Turn Ward names and Ward colors on or off, and change the color strength and border for all wards or one.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Ward focus",
      body: "In Data layers, pick a ward to zoom to it and see its top 5 roads.",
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
      route: "/menu",
      target: "menu-list",
      title: "The Menu",
      body: "Now the Menu. Open any section from the list, or search to find anything.",
    },
    {
      route: "/menu",
      target: "menu-inbox",
      title: "Inbox",
      body: "City admins read feedback sent to the City here; the badge counts unread messages.",
      needs: "admin",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: (ctx) =>
        `Roads at V/C ${ctx.watchLineLabel} and up: ${ctx.watchList} right now.`,
    },
    {
      route: "/about/findings",
      target: "findings-list",
      title: "Key findings",
      body: "The top road in each ward first, then the over-capacity road and the watch list.",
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
    glossaryStep,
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
      title: "When and where crashes happen",
      body: "When and where crashes were recorded: time of day, day, month, and at an intersection or along the road.",
    },
    {
      route: "/about/reasons",
      target: "reasons-list",
      title: "Crash reasons",
      body: "Every police-recorded crash reason, with search and ward and year filters.",
    },
    {
      route: "/about/sources",
      target: "sources-list",
      title: "Sources",
      body: "Where each data source came from and how we used it.",
    },
    {
      route: "/about/downloads",
      target: "downloads-tools",
      title: "Downloads",
      body: "Download the City count files, our rankings and the segment map.",
    },
    {
      route: "/section/update",
      target: "menu-update",
      title: "Update data",
      body: "Add new data, save versions, or go back to the original rankings.",
    },
    {
      route: "/section/update",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings under a name and open them again later.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Upload new data",
      body: "Choose the results from the Excel tool or Colab, check the preview, then confirm. Afterward, Rankings shows how far each road moved.",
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
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "Notes on the data",
      body: (ctx) =>
        `Notes on the data: ${ctx.recommendations.map((r) => r.title).join("; ")}.`,
    },
    {
      route: "/feedback",
      target: "feedback-form",
      title: "Send feedback to the City",
      body: "Report a road problem, a signal or a data issue, with photos and a location if you like. It isn’t for emergencies.",
    },
    {
      route: "/about/strengths",
      target: "strengths-list",
      title: "What’s strong and what’s missing",
      body: "From Menu → About: where the data is solid and the gaps to know about.",
    },
    {
      route: "/about/timeline",
      target: "timeline-list",
      title: "Timeline and lessons learned",
      body: "How the project went and what we learned.",
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "Ask a question",
      body: "Now the Chatbot. Ask about a road, a ward or how the rankings work, or tap Questions for ideas.",
    },
    {
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "Find past conversations, rename or delete them. They’re saved to your account.",
      needs: "account",
    },
    {
      route: "/account",
      target: "account-page",
      title: "Your account page",
      body: "Change your name, username, email or password. Sign out and Delete account both ask first.",
      needs: "account",
    },
    {
      route: "/section/settings",
      target: "menu-appearance",
      title: "Settings",
      body: "Change the app color, font and text size, or turn on Dark mode, Bold text or colorblind-friendly colors.",
    },
    {
      route: "/section/settings",
      target: "settings-admin",
      title: "Admin settings",
      body: "Your own watch line. It only changes your view; everyone else sees 0.80.",
      needs: "admin",
    },
    {
      route: "/",
      target: "home-help",
      title: "Help and the tours",
      body: "Take any tour again with the ? button. Resume tour in Menu → Help picks up where you stopped.",
    },
  ];
}

/** The Admin tour: only for City admins (their two extra tools). */
function adminSteps(): TourStep[] {
  return [
    {
      route: "/menu",
      target: "menu-inbox",
      title: "Your Inbox",
      body: "City admins have an Inbox in the Menu for feedback sent to the City. The badge counts unread messages.",
      needs: "admin",
    },
    {
      route: "/inbox",
      target: "inbox-list",
      title: "Reading feedback",
      body: "Unread messages are bold. Filter, search, open one to read it, then mark it unread, archive it or reply by email.",
      needs: "admin",
    },
    {
      route: "/section/settings",
      target: "settings-admin",
      title: "Your watch line",
      body: "In Settings → Admin, set your own watch line. It only changes your view; everyone else sees 0.80.",
      needs: "admin",
    },
    {
      route: "/about/watch",
      target: "watch-line-admin",
      title: "On the Watch list",
      body: "The same box is at the top of the Watch list. Reset to 0.80 puts it back.",
      needs: "admin",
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
      body: "Now on Rankings. Pick a ward and a ranking, then tap a row for details.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Explore Norman’s roads",
      body: "Now on the map. Search for a road or ward and tap it; Data layers changes what the map shows.",
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "Ask about the analysis",
      body: "Now the Chatbot. Try a suggested question, or ask which road ranks first in a ward.",
    },
    {
      route: "/menu",
      target: "menu-data",
      title: "Update the results",
      body: "Finally the Menu. Rerun the Excel tool or Colab, then add the results in Update data.",
    },
  ],
  detailed: detailedSteps(),
  presentation: presentationSteps(),
  admin: adminSteps(),
};

/** The tours someone can pick: the Admin tour only for City admins. */
export const tourModesFor = (access: TourAccess): TourMode[] =>
  access.admin
    ? ["short", "detailed", "presentation", "admin"]
    : ["short", "detailed", "presentation"];

/**
 * A tour's steps for this person: guests skip the steps that need an account,
 * and only City admins see admin steps.
 */
export function tourStepsFor(mode: TourMode, access: TourAccess) {
  return tourSteps[mode].filter(
    (s) =>
      !s.needs ||
      (s.needs === "account" && access.signedIn) ||
      (s.needs === "admin" && access.admin),
  );
}

export function getTourStep(
  tour: ActiveTour | null,
  access: TourAccess = guestAccess,
) {
  return tour ? tourStepsFor(tour.mode, access)[tour.step] : undefined;
}

export const stepText = (text: Text, ctx: TourContext) =>
  typeof text === "function" ? text(ctx) : text;
