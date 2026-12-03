import type { Href } from "expo-router";
import type { MapLayer } from "../analysis/mapLayers";
import type { TourContext } from "../analysis/tourContext";
import type { TourTargetId } from "../components/tourTargets";

export type TourMode = "short" | "detailed" | "presentation" | "admin";
export type ActiveTour = { mode: TourMode; step: number };

export const tourNames: Record<TourMode, string> = {
  short: "Short tour",
  detailed: "Detailed tour",
  presentation: "Presentation tour",
  admin: "Admin tour",
};

/** The Presentation tour in one line: the start screen and the tour picker. */
export const presentationTourDescription =
  "Follow our presentation: Home, the map, search, Rankings, updating the data, accounts and feedback, the City’s admin tools (sample screens if you’re not an admin) and the chatbot.";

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
  /**
   * App state the step needs, set when the step shows: a road selected on
   * the map (its card opens), or a ward picked on Rankings.
   */
  setup?: (ctx: TourContext) => {
    selected?: string | null;
    ward?: number;
    rankCitywide?: boolean;
    /** A new value resets the map's view (the whole city, no filters). */
    mapReset?: number;
    /** The map's ward focus (undefined: all of Norman, no ward zoomed). */
    mapScopeWard?: number;
    mapCrashYear?: number;
  };
  /** The map's search opens with this typed in (shows "Did you mean…?"). */
  searchDemo?: string;
  /** The map opens this panel for the step (Data layers or Filters). */
  mapPanel?: "layers" | "filters";
  /** Layers to show or hide on the map during this step (not saved). */
  mapView?: {
    layers: Partial<Record<MapLayer, boolean>>;
    /**
     * On phones, the map's middle sits this fraction of the screen lower, so
     * all of Norman shows below the tour card.
     */
    lowerCity?: number;
  };
  /**
   * Shown only to signed-in people ("account": chats saved to the account,
   * the account page) or only to City admins ("admin").
   */
  /**
   * Who sees the step: "account" (signed in), "admin" (City admins), or
   * "notAdmin" (everyone else; the sample version of an admin screen).
   */
  needs?: "account" | "admin" | "notAdmin";
};

/** Who's taking the tour: decides which steps show. */
export type TourAccess = { signedIn: boolean; admin: boolean };
export const guestAccess: TourAccess = { signedIn: false, admin: false };

/** A road page for the citywide #1 combined segment. */
const topRoad = (ctx: TourContext) =>
  ctx.topCombinedId ? { id: ctx.topCombinedId } : undefined;


// The Glossary step that replaces the one-term-at-a-time steps.
const glossaryStep: TourStep = {
  route: "/about/glossary",
  target: "glossary-search",
  title: "The Glossary",
  body: "Not sure what V/C, LOS E, collisions or the combined score mean? The Glossary explains every term in plain words.",
};

const watchLineToolText = `Admins can set their own watch line to see which roads are getting close to full. It only changes their own view; everyone else still sees the default.`;
const addDataText =
  "In Menu → Update data, the City can upload new counts or crashes and re-rank. **Fix file format** rearranges a file’s columns without changing its data.";
const restoreText = "Go back to the latest official rankings at any time.";
const finalizeToolText =
  "Admins finalize checked data so it becomes the new official base for everyone. Official versions has a year picker to switch everyone to any finalized year, with the same warnings.";

/**
 * What the map shows during the presentation tour's map steps: every road
 * segment and the ward colors, so the audience sees all of Norman. One
 * layers object for all three steps, so the layers don't redraw between them.
 */
const presentationLayers = { segments: true, wards: true };
const presentationMap: TourStep["mapView"] = { layers: presentationLayers };
/** The full-map step: the same layers, with all of Norman below the card. */
const presentationCity: TourStep["mapView"] = {
  layers: presentationLayers,
  lowerCity: 0.18,
};

/** The presentation tour's road and ward, so the story connects. */
const storyWard = 7;

/**
 * The presentation tour, in the team's presentation order (14 steps for
 * admins, 12 for everyone else): Home's summary and map card, the full map,
 * a road on the map, Search, Rankings, Update data (admins), account,
 * feedback, the City's admin tools, and the Chatbot last (Done). It follows
 * one road (Lindsey St, Berry Rd → Jenkins Ave) and Ward 7 in the background.
 */
function presentationSteps(): TourStep[] {
  return [
    {
      route: "/",
      target: "home-data",
      title: "The big picture",
      body: "Home gives you the most important numbers at a glance: how many roads are ranked, how many are over capacity, and how many are on the watch list.",
    },
    {
      route: "/",
      target: "home-map",
      title: "Every segment, by ward",
      // The full map is built in the background during this step, already
      // showing all of Norman (no ward focus, no road selected).
      setup: () => ({
        selected: null,
        mapScopeWard: undefined,
        mapCrashYear: undefined,
      }),
      body: "The map card shows every road segment in Norman’s eight wards.",
    },
    {
      route: "/search",
      target: "map-layers",
      title: "The full map",
      // All of Norman: no ward focus (the saved ward would zoom into it and
      // fade the rest), no crash year, the whole city in view.
      setup: () => ({
        selected: null,
        mapReset: Date.now(),
        mapScopeWard: undefined,
        mapCrashYear: undefined,
      }),
      mapView: presentationCity,
      body: "Layers lets you choose what the map shows: V/C ratio, collisions, combined ranking, crash hotspots, ward names and colors, and data gaps. You can also focus on one ward or pick a crash year.",
    },
    {
      route: "/search",
      target: "map-card",
      title: "Tap a segment",
      mapView: presentationMap,
      setup: (ctx) => ({ selected: ctx.storyRoadId ?? null }),
      body: "Tap any segment to see its numbers. Here’s Lindsey St, from Berry Rd to Jenkins Ave.",
    },
    {
      // Right after "Tap a segment", on the same page: the map stays mounted
      // and the selected road is cleared without re-creating it.
      route: "/search",
      target: "map-search",
      title: "Search",
      mapView: presentationMap,
      setup: () => ({ selected: null }),
      body: "Find any street or ward. Typos are fine: “linsey” still finds Lindsey St.",
    },
    {
      route: "/ranks",
      // The list picker and the ward picker together, so the card sits
      // beside what it describes. Ward 7 stays selected for the story.
      target: "ranks-wards",
      title: "Rankings",
      setup: () => ({ ward: storyWard, rankCitywide: false }),
      body: "All 24 lists are here: V/C ratio, Collisions and Combined for each of the eight wards. Every row shows its status and V/C.",
    },
    // Admin tools, shown to everyone in this tour: the real screens for
    // admins, read-only samples (/tour-admin, labeled Sample, every button
    // off) for everyone else. Nothing is imported, saved or changed.
    {
      route: "/section/update",
      target: "menu-update",
      title: "Add new data",
      body: addDataText,
      needs: "admin",
    },
    {
      route: "/tour-admin",
      params: () => ({ view: "update" }),
      target: "demo-update",
      title: "Add new data",
      body: addDataText,
      needs: "notAdmin",
    },
    {
      // Sample for everyone: a real preview needs a real import.
      route: "/tour-admin",
      params: () => ({ view: "preview" }),
      target: "demo-import-preview",
      title: "What happens when you import",
      body: "Before anything changes, the app shows what will: rows matched, new crashes, and how many segments change rank. Nothing changes until you confirm.",
    },
    {
      route: "/section/update",
      target: "update-restore",
      title: "Restore official rankings",
      body: restoreText,
      needs: "admin",
    },
    {
      route: "/tour-admin",
      params: () => ({ view: "restore" }),
      target: "demo-restore",
      title: "Restore official rankings",
      body: restoreText,
      needs: "notAdmin",
    },
    {
      route: "/menu",
      target: "menu-account",
      title: "Account",
      body: "Use Norman Flow as a guest, or sign in to keep saved versions on every device.",
    },
    {
      route: "/menu",
      target: "menu-feedback",
      title: "Send feedback to the City",
      body: "Anyone can send the City a message, with a location or a pin and photos.",
    },
    // City admin tools. The Inbox and a report are the sample screen for
    // everyone (a real inbox shows real people's names and emails). The
    // watch line and Finalize data are the real controls for admins (only
    // pointed at, never run) and the sample for everyone else.
    {
      route: "/tour-admin",
      params: () => ({ view: "inbox" }),
      target: "demo-inbox-list",
      title: "The City’s inbox",
      body: "Every admin sees every report, with its location and photos. Read, archive, star, notes and delete are just for each admin.",
    },
    {
      route: "/tour-admin",
      params: () => ({ view: "report" }),
      target: "demo-report",
      title: "Open a report",
      body: "A report shows its message, location and photos. Admins can email, share or export it to pass it along.",
    },
    {
      route: "/section/settings",
      target: "watch-line-settings",
      title: "Watch line",
      body: watchLineToolText,
      needs: "admin",
    },
    {
      route: "/tour-admin",
      params: () => ({ view: "watch" }),
      target: "demo-watch-line",
      title: "Watch line",
      body: watchLineToolText,
      needs: "notAdmin",
    },
    {
      route: "/account",
      target: "finalize-data",
      title: "Finalize data",
      body: finalizeToolText,
      needs: "admin",
    },
    {
      route: "/tour-admin",
      params: () => ({ view: "finalize" }),
      target: "demo-finalize",
      title: "Finalize data",
      body: finalizeToolText,
      needs: "notAdmin",
    },
    // Last: the Chatbot (its button says Done).
    {
      route: "/chat",
      target: "chat-questions",
      title: "The Chatbot",
      body: "Ask about the data, or how to find something in the app. Try a suggested question.",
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
      body: "Norman Flow ranks Norman’s road segments ward by ward for traffic load (**V/C**) and police-recorded crashes. This tour covers every screen.",
    },
    {
      route: "/",
      target: "home-buttons",
      title: "Help and account buttons",
      body: "The **?** button (top right) opens the tours. The round **account** button beside it signs you in; everything works as a guest too.",
    },
    {
      route: "/",
      title: "Install it as an app",
      body: "Add Norman Flow to your home screen from the **Install** banner or **Menu → Help → Install app**.",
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
      body: "Now on Home. The **map card** shows every road and ward; tap it for the full map.",
    },
    {
      route: "/",
      target: "home-data",
      title: "Ranked roads, over capacity, watch list",
      body: "How many roads are ranked, how many are over capacity and how many are on the **Watch list**. Tap a card for its list.",
    },
    {
      route: "/",
      target: "home-wards",
      title: "Rankings by ward",
      body: "Tap a ward under **Rankings by ward** to open its Combined list.",
    },
    {
      route: "/",
      target: "home-for-you",
      title: "For you",
      body: "**For you** (the bottom of Home) keeps the roads and wards you pin and the last road pages you opened.",
    },
    {
      route: "/",
      target: "home-glance",
      title: "At a glance and More about this data",
      body: "**At a glance** sums up a ward. **More about this data** explains what went into the rankings.",
    },
    {
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "One card for each part of the data. Tap a card to learn more.",
    },
    {
      route: "/data/segments",
      target: "data-source",
      title: "A data page",
      body: "Where this data came from and how we used it.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Pick a ward",
      body: "Now on Rankings. Pick a ward at the top; a road on a ward line is ranked in each ward it touches.",
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "Pick a list",
      body: "Switch between **V/C ratio**, **Collisions** and **Combined** (the first button above the list).",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Sort and status labels",
      body: "**Sort** (the button above the list) changes the order without changing ranks. Turn the status labels off there too.",
    },
    {
      route: "/ranks",
      target: "ranks-export",
      title: "Search and download",
      body: "**Search** finds a road in the list. **Download** (above the list) saves it as an Excel workbook or a PDF.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Rows and ties",
      body: "Tap a row for the road’s page, or the arrow for a quick look. Roads with the same score share a rank.",
    },
    {
      route: "/ranks",
      target: "ranks-glance",
      title: "At a glance",
      body: "**At a glance** (above the list) sums up the ward you picked.",
    },
    {
      route: "/glance",
      target: "glance-page",
      title: "Ward at a glance",
      body: "The ranked roads, over-capacity roads, watch list and #1 road for a ward. Tap a row to open it.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-now",
      title: "A road’s page",
      body: "Every road has a page: its highest traffic count, capacity, **V/C** and crashes.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-ranks",
      title: "The road’s ranks",
      body: "Its rank on each list, in each ward it touches and across all wards.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "Traffic counts by year",
      body: "Each count year against the watch line. The rankings use the highest count.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-crashes",
      title: "Crashes by year",
      body: "This road’s police-recorded crashes per year; the last year is partial.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-actions",
      title: "Share, Google Maps and Compare",
      body: "**Share** sends a link, **Open in Google Maps** shows the road in Maps, and **Compare** puts it beside another road.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-pin",
      title: "Pin to Home",
      body: "**Pin to Home** puts this road in **For you** on Home.",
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
      setup: () => ({ selected: null }),
      body: "Now on the map. Search for a street or ward; **Did you mean…** catches typos.",
    },
    {
      route: "/search",
      target: "map-modes",
      title: "Map style",
      body: "**Map style** (top right) switches between the street map and satellite photos.",
    },
    {
      route: "/search",
      target: "layer-segments",
      mapPanel: "layers",
      title: "Data layers",
      body: "**Layers** (the top round button on the right) opens this panel. Each card’s switch turns a layer on or off, like **Road segments**.",
    },
    {
      route: "/search",
      target: "layer-combined",
      mapPanel: "layers",
      title: "Heat layers for the rankings",
      body: "Color the ranked roads by **Combined ranking**, **V/C ratio** or **Collisions**, one at a time.",
    },
    {
      route: "/search",
      target: "layer-hotspots",
      mapPanel: "layers",
      title: "Crash hotspots",
      body: "**Crash hotspots** shows where police-recorded crashes cluster, by year, with the top crash segments numbered.",
    },
    {
      route: "/search",
      target: "layer-gaps",
      mapPanel: "layers",
      title: "Data gaps",
      body: "**Data gaps** shows roads that can’t be ranked yet: no traffic count, or collector roads.",
    },
    {
      route: "/search",
      target: "layer-wards",
      mapPanel: "layers",
      title: "Ward names, colors and focus",
      body: "In **Ward boundaries**, turn ward names and colors on or off, or pick a ward to zoom to it.",
    },
    {
      route: "/search",
      target: "filters-panel",
      mapPanel: "filters",
      title: "Filters",
      body: "**Filters** (under Layers) narrows the map: a ward, the top 10 or 20, the watch list, lane type and more.",
    },
    {
      route: "/search",
      target: "map-zoom",
      title: "Zoom and reset",
      body: "**+** and **−** zoom; pinch, scroll or double-click work too. **Reset view** (the arrow above them) starts over.",
    },
    {
      route: "/search",
      target: "map-card",
      title: "Tap a segment or a ward",
      setup: (ctx) => ({ selected: ctx.topCombinedId ?? null }),
      body: "Tap a road for its card, like this one. Tap inside a ward for that ward’s summary.",
    },
    {
      route: "/menu",
      target: "menu-list",
      title: "The Menu",
      setup: () => ({ selected: null }),
      body: "Now the Menu. Open any group, or search for what you need, like “pothole” or “definitions”.",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: "Roads at or above the watch line, getting close to full. From **Menu → Findings**.",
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
      body: "Five steps from traffic counts and crashes to a combined score, from **Menu → How it works**.",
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
      body: "How police crash reports were placed on road segments, and the crashes by segment, ward and year.",
    },
    {
      route: "/about/patterns",
      target: "patterns-filters",
      title: "When and where crashes happen",
      body: "Time of day, day, month, and at an intersection or along the road.",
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
      body: "Where each data source came from and how we used it, from **Menu → Data**.",
    },
    {
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "Our ideas: improving the data",
      body: "Our ideas for better data: review the top of each ward list first, re-count where it matters, track a yearly watch line and improve data at the source.",
    },
    {
      route: "/feedback",
      target: "feedback-form",
      title: "Send feedback to the City",
      body: "Report a road problem or a data issue, with a location and photos if you like. It isn’t for emergencies.",
    },
    {
      route: "/about/strengths",
      target: "strengths-list",
      title: "What’s strong and what’s missing",
      body: "From **Menu → About**: where the data is solid and the gaps to know about.",
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "Ask a question",
      body: "Now the Chatbot. Ask about the data or how to find something; **Questions** (top) has ideas.",
    },
    {
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "**Chats** keeps past conversations, saved to your account.",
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
      body: "In **Menu → Settings**: app color, font and text size, Dark mode, Bold text and colorblind-friendly colors.",
    },
    {
      route: "/",
      target: "home-buttons",
      title: "Help and the tours",
      body: "Take any tour again with the **?** button. **Pause** any step to look around, then tap **Resume tour**.",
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
      body: "City admins have an **Inbox** in the Menu for feedback sent to the City. The badge counts unread messages.",
      needs: "admin",
    },
    {
      route: "/inbox",
      target: "inbox-list",
      title: "Reading feedback",
      body: "Unread messages are bold. **Select** messages to mark, star, archive, delete or pass them along; that only changes your own inbox.",
      needs: "admin",
    },
    {
      route: "/section/update",
      target: "menu-update",
      title: "Update data",
      body: "**Menu → Update data**: add new data and re-rank, fix a file’s format, save versions, or look at what changed.",
      needs: "admin",
    },
    {
      route: "/section/update",
      target: "update-restore",
      title: "Restore official rankings",
      body: "**Restore official rankings** goes back to the latest official data at any time; it asks first.",
      needs: "admin",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Upload new data",
      body: "Choose a new year of traffic counts or crash data, check the preview, then confirm. The app re-ranks every ward.",
      needs: "admin",
    },
    {
      route: "/about/excel",
      target: "excel-tool",
      title: "The Excel tool",
      body: "Another way to rerun the rankings, in Excel on a computer: **Import data files**, **Update Rankings**, save.",
      needs: "admin",
    },
    {
      route: "/about/colab",
      target: "colab-steps",
      title: "Google Colab",
      body: "The steps to rebuild the rankings from the City’s data in Google Colab.",
      needs: "admin",
    },
    {
      route: "/about/downloads",
      target: "downloads-tools",
      title: "Downloads",
      body: "The raw files: the City count workbooks, our rankings CSV and the segment map.",
      needs: "admin",
    },
    {
      route: "/diagnostics",
      target: "diagnostics-review",
      title: "Analysis review",
      body: "Matched and unmatched records and lane checks, for checking an upload.",
      needs: "admin",
    },
    {
      route: "/about/timeline",
      target: "timeline-list",
      title: "Timeline and lessons learned",
      body: "How the project went and what the team learned.",
      needs: "admin",
    },
    {
      route: "/section/settings",
      target: "settings-admin",
      title: "Your watch line",
      body: "In **Settings → Admin**, set your own watch line. It only changes your view; everyone else sees the default.",
      needs: "admin",
    },
    {
      route: "/about/watch",
      target: "watch-line-admin",
      title: "On the Watch list",
      body: "The same box is at the top of the **Watch list**. Reset puts the default back.",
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
      target: "menu-list",
      title: "Everything else is in the Menu",
      body: "Finally the Menu: the watch list, the Glossary, crash data, feedback to the City and Settings. Search it for anything.",
    },
  ],
  detailed: detailedSteps(),
  presentation: presentationSteps(),
  admin: adminSteps(),
};

/** The tours someone can pick: the Admin tour only for City admins. */
export const tourModesFor = (access: TourAccess): TourMode[] =>
  // The Presentation tour comes first in the tour picker.
  access.admin
    ? ["presentation", "short", "detailed", "admin"]
    : ["presentation", "short", "detailed"];

/**
 * A tour's steps for this person: guests skip the steps that need an account,
 * and only City admins see admin steps.
 */
export function tourStepsFor(mode: TourMode, access: TourAccess) {
  return tourSteps[mode].filter(
    (s) =>
      !s.needs ||
      (s.needs === "account" && access.signedIn) ||
      (s.needs === "admin" && access.admin) ||
      (s.needs === "notAdmin" && !access.admin),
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
