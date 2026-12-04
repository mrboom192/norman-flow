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
  "Follow our presentation: Home, the map, search, Rankings, adding new data and fixing file formats, accounts and feedback, the City’s admin tools (sample screens if you’re not an admin) and the chatbot.";

/** The Presentation tour's two Update data steps. */
export const presentationAddData =
  "In Menu → Update data, the City can upload new traffic counts or crashes and re-rank.";
export const presentationFixFormat =
  "Fix file format rearranges a file’s columns into the right order without changing any of its data.";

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
    /** The Rankings list that shows (Combined shows the weighting control). */
    rankKind?: "vc" | "collisions" | "combined";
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
  /** The detailed tour's section, shown as a heading in the step list. */
  section?: TourSection;
  /**
   * What else the step explains (detailed tour): Menu item keys, Menu groups
   * (`group:<id>`) and page paths. Checked by detailed-tour-coverage.test.ts.
   */
  covers?: string[];
};

/** The detailed tour's sections, in order. */
export const tourSections = [
  "Home",
  "Map",
  "Rankings",
  "Road page",
  "Search & Chatbot",
  "Data & Updates",
  "Settings & Account",
  "Feedback",
  "Admin tools",
  "Help & About",
] as const;
export type TourSection = (typeof tourSections)[number];

/** The sample screens (src/app/tour-admin.tsx `DemoView`). */
type DemoViewName =
  | "update"
  | "preview"
  | "restore"
  | "inbox"
  | "report"
  | "watch"
  | "finalize"
  | "fixformat"
  | "manage"
  | "tools"
  | "importreport";

/** Who's taking the tour: decides which steps show. */
export type TourAccess = { signedIn: boolean; admin: boolean };
export const guestAccess: TourAccess = { signedIn: false, admin: false };

/** A road page for the citywide #1 combined segment. */
const topRoad = (ctx: TourContext) =>
  ctx.topCombinedId ? { id: ctx.topCombinedId } : undefined;

/** Compare: the story road (Lindsey St) beside the citywide #1. */
const compareRoads = (ctx: TourContext): Record<string, string> | undefined => {
  const a = ctx.storyRoadId;
  const b = ctx.topCombinedId;
  if (a && b && a !== b) return { a, b };
  return b ? { a: b } : undefined;
};

// The Glossary step that replaces the one-term-at-a-time steps.
const glossaryStep: TourStep = {
  route: "/about/glossary",
  target: "glossary-search",
  title: "The Glossary",
  body: "Not sure what V/C, LOS E, collisions or the combined score mean? The Glossary explains every term in plain words.",
};

const watchLineToolText = `Admins can set their own watch line to see which roads are getting close to full. It only changes their own view; everyone else still sees the default.`;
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
      // The ward picker and the list picker together (ward first), so the
      // card sits beside what it describes. Ward 7 stays selected for the story.
      target: "ranks-wards",
      title: "Rankings",
      setup: () => ({ ward: storyWard, rankCitywide: false }),
      body: "All 24 lists are here: pick a ward on the left, then V/C ratio, Collisions or Combined on the right. Every row shows its status and V/C.",
    },
    // Admin tools, shown to everyone in this tour: the real screens for
    // admins, read-only samples (/tour-admin, labeled Sample, every button
    // off) for everyone else. Nothing is imported, saved or changed.
    {
      route: "/section/update",
      target: "menu-update",
      title: "Add new data",
      body: presentationAddData,
      needs: "admin",
    },
    {
      route: "/tour-admin",
      params: () => ({ view: "update" }),
      target: "demo-update",
      title: "Add new data",
      body: presentationAddData,
      needs: "notAdmin",
    },
    {
      route: "/section/update",
      target: "update-fixformat",
      title: "Fix file format",
      body: presentationFixFormat,
      needs: "admin",
    },
    {
      route: "/tour-admin",
      params: () => ({ view: "update" }),
      target: "demo-fixformat-row",
      title: "Fix file format",
      body: presentationFixFormat,
      needs: "notAdmin",
    },
    {
      // Sample for everyone: a real preview needs a real import.
      route: "/tour-admin",
      params: () => ({ view: "preview" }),
      target: "demo-import-preview",
      title: "What happens when you import",
      body: "Before anything changes, the app shows what will: rows matched, what was cleaned, and how many segments change rank. Nothing changes until you press Import.",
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
    // City admin tools. The Inbox is the sample screen for everyone (a real
    // inbox shows real people's names and emails). The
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
 * The detailed tour: every page and every button, in sections (Home, Map,
 * Rankings, Road page, Search & Chatbot, Data & Updates, Settings & Account,
 * Feedback, Admin tools, Help & About). The step list shows the section names
 * so people can jump to one. Admin tools are the real screens for admins and
 * read-only samples (/tour-admin) for everyone else. Steps only open pages
 * and point at things: nothing is imported, saved or changed.
 *
 * `covers` lists the Menu items (MenuScreen `key`), Menu groups
 * (`group:<id>`) and extra pages (paths) a step explains, so
 * __tests__/detailed-tour-coverage.test.ts can check nothing is left out.
 */
function detailedSteps(): TourStep[] {
  const home = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Home",
  });
  const map = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Map",
  });
  const ranks = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Rankings",
  });
  const road = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Road page",
  });
  const search = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Search & Chatbot",
  });
  const data = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Data & Updates",
  });
  const settings = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Settings & Account",
  });
  const feedback = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Feedback",
  });
  const admin = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Admin tools",
  });
  const help = (s: Omit<TourStep, "section">): TourStep => ({
    ...s,
    section: "Help & About",
  });
  /** The real admin screen for admins, the sample for everyone else. */
  const both = (
    wrap: (s: Omit<TourStep, "section">) => TourStep,
    real: Omit<TourStep, "section" | "needs">,
    view: DemoViewName,
    target: TourTargetId,
    sample?: Pick<TourStep, "title" | "body">,
  ): TourStep[] => [
    wrap({ ...real, needs: "admin" }),
    wrap({
      route: "/tour-admin",
      params: () => ({ view }),
      target,
      title: sample?.title ?? real.title,
      body: sample?.body ?? real.body,
      covers: real.covers,
      needs: "notAdmin",
    }),
  ];
  return [
    // ─── Home ───
    home({
      route: "/",
      title: "Welcome to Norman Flow",
      body: "Norman Flow ranks Norman’s road segments ward by ward for traffic load (**V/C**) and police-recorded crashes. Use the step list to jump to any section.",
    }),
    home({
      route: "/",
      target: "home-map",
      title: "The map card",
      body: "Now on Home. The **map card** shows every road and ward; tap it, or the full-map button, for the whole map.",
    }),
    home({
      route: "/",
      target: "home-data",
      title: "Ranked roads, over capacity, watch list",
      body: "How many roads are ranked, how many are over capacity and how many are on the **Watch list**. Tap a card for its list, or **ⓘ** for what it means.",
    }),
    home({
      route: "/",
      target: "home-wards",
      title: "Rankings by ward",
      body: "Tap a ward under **Rankings by ward** to open its Combined list.",
    }),
    home({
      route: "/",
      target: "home-glance",
      title: "At a glance and More about this data",
      body: "**At a glance** sums up a ward. **More about this data** explains what went into the rankings.",
    }),
    home({
      route: "/",
      target: "home-for-you",
      title: "For you",
      body: "**For you** (the bottom of Home) keeps the roads and wards you pin and the last road pages you opened. Its **⋯** menu edits pins or hides it.",
    }),
    home({
      route: "/",
      title: "Install it as an app",
      body: "Add Norman Flow to your home screen from the **Install** banner or **Menu → Help → Install app**.",
      covers: ["install"],
    }),
    home({
      route: "/",
      title: "Offline",
      body: "Without internet, rankings and road pages keep working with the data already loaded. Signing in and map streets wait until you’re back online.",
    }),

    // ─── Map ───
    map({
      route: "/search",
      target: "map-layers",
      title: "The full map",
      setup: () => ({
        selected: null,
        mapReset: Date.now(),
        mapScopeWard: undefined,
        mapCrashYear: undefined,
      }),
      body: "Now on the map. Every road segment and ward in Norman; the buttons on the right change what it shows.",
      covers: ["map"],
    }),
    map({
      route: "/search",
      target: "map-modes",
      title: "Map style",
      body: "**Map style** (top right) switches between the street map and satellite photos, with or without labels.",
    }),
    map({
      route: "/search",
      target: "layer-segments",
      mapPanel: "layers",
      title: "Data layers",
      body: "**Layers** (the top round button on the right) opens this panel. Each card’s switch turns a layer on or off, like **Road segments**.",
      covers: ["/layers"],
    }),
    map({
      route: "/search",
      target: "layer-combined",
      mapPanel: "layers",
      title: "Heat layers for the rankings",
      body: "Color the ranked roads by **Combined ranking**, **V/C ratio** or **Collisions**, one at a time. Each card has opacity and thickness.",
    }),
    map({
      route: "/search",
      target: "layer-hotspots",
      mapPanel: "layers",
      title: "Crash hotspots",
      body: "**Crash hotspots** shows where police-recorded crashes cluster, by year, with the top crash segments numbered.",
    }),
    map({
      route: "/search",
      target: "layer-gaps",
      mapPanel: "layers",
      title: "Data gaps",
      body: "**Data gaps** shows roads that can’t be ranked yet: no traffic count, or collector roads.",
    }),
    map({
      route: "/search",
      target: "layer-wards",
      mapPanel: "layers",
      title: "Ward names, colors and focus",
      body: "In **Ward boundaries**, turn ward names and colors on or off, style one ward, or pick a ward to zoom to it.",
    }),
    map({
      route: "/search",
      target: "filters-panel",
      mapPanel: "filters",
      title: "Filters",
      body: "**Filters** (under Layers) narrows the map: a ward, the top roads, the watch list, lane type, crash years and more.",
    }),
    map({
      route: "/search",
      target: "map-zoom",
      title: "Zoom and reset",
      body: "**+** and **−** zoom; pinch, scroll or double-click work too. **Reset view** (the arrow above them) starts over.",
    }),
    map({
      route: "/search",
      target: "map-card",
      title: "Tap a segment or a ward",
      setup: (ctx) => ({ selected: ctx.topCombinedId ?? null }),
      body: "Tap a road for its card: **View details**, **Open in Google Maps** and **Compare**. Tap inside a ward for that ward’s summary.",
    }),

    // ─── Rankings ───
    ranks({
      route: "/ranks",
      target: "ranks-wards",
      title: "Pick a ward",
      setup: () => ({ selected: null }),
      body: "Now on Rankings. Pick a ward; a road on a ward line is ranked in each ward it touches.",
      covers: ["rankings"],
    }),
    ranks({
      route: "/ranks",
      target: "ranks-metrics",
      title: "Pick a list",
      body: "Then switch between **V/C ratio**, **Collisions** and **Combined** (the second button, next to the ward).",
    }),
    ranks({
      route: "/ranks",
      target: "ranks-weighting",
      title: "Combined weighting",
      setup: () => ({ rankKind: "combined" }),
      body: "On **Combined**, this sets how much V/C and collisions count. the **Official** button puts the official rankings back; other weights are your own what-if.",
      covers: ["weighting", "capacity-level"],
    }),
    ranks({
      route: "/ranks",
      target: "ranks-sort",
      title: "Sort and status labels",
      body: "**Sort** changes the order without changing ranks. Turn the status labels off there too.",
    }),
    ranks({
      route: "/ranks",
      target: "ranks-export",
      title: "Search and download",
      body: "**Search** finds a road in the list. **Download** saves the rankings as an Excel workbook.",
    }),
    ranks({
      route: "/ranks",
      target: "ranks-pdf",
      title: "Save as PDF",
      body: "**Save as PDF** prints the list that’s showing, with ties marked.",
    }),
    ranks({
      route: "/ranks",
      target: "ranks-pin",
      title: "Pin a ward to Home",
      body: "**Pin** puts this ward’s list in **For you** on Home.",
    }),
    ranks({
      route: "/ranks",
      target: "ranks-first",
      title: "Rows and ties",
      body: "Tap a row for the road’s page, or the arrow for a quick look with **Show on map** and **Compare**. Roads with the same score share a rank.",
    }),
    ranks({
      route: "/ranks",
      target: "ranks-glance",
      title: "At a glance",
      body: "**At a glance** (above the list) sums up the ward you picked.",
    }),
    ranks({
      route: "/glance",
      target: "glance-page",
      title: "Ward at a glance",
      body: "The ranked roads, over-capacity roads, watch list and #1 road for a ward. Tap a row to open it.",
    }),

    // ─── Road page ───
    road({
      route: "/road",
      params: topRoad,
      target: "road-now",
      title: "A road’s page",
      body: "Every road has a page: its highest traffic count, capacity, **V/C** and crashes. Tap **ⓘ** for how each is worked out.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-segment",
      title: "The segment",
      body: "Its length, wards, lanes and the capacity used for it.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-ranks",
      title: "The road’s ranks",
      body: "Its rank on each list, in each ward it touches and across all wards.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-counts",
      title: "Traffic counts by year",
      body: "Each count year against the watch line. The rankings use the highest count.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-crashes",
      title: "Crashes by year",
      body: "This road’s police-recorded crashes per year; the last year is partial. **View as table** shows the numbers.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-reasons",
      title: "Police-recorded reasons",
      body: "The reasons police wrote on this road’s crash reports, as recorded.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-actions",
      title: "Share, Google Maps and Compare",
      body: "**Share** sends a link, **Open in Google Maps** shows the road in Maps, and **Compare** puts it beside another road.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-change-button",
      title: "Change road type",
      body: "**Change road type** tries another road type, for construction or a lane change, and shows the new capacity and V/C before you save. All the lists re-rank.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-pin",
      title: "Pin to Home",
      body: "**Pin to Home** puts this road in **For you** on Home.",
    }),
    road({
      route: "/road",
      params: topRoad,
      target: "road-report",
      title: "Report something about this road",
      body: "Send the City a message about this road, with photos if you like. It isn’t for emergencies.",
    }),
    road({
      route: "/compare",
      params: compareRoads,
      target: "road-compare",
      title: "Compare two roads",
      body: "Two roads side by side: status, traffic, capacity, crashes and ranks. **Swap** and **Clear comparison** are at the top.",
    }),

    // ─── Search & Chatbot ───
    search({
      route: "/search",
      target: "map-search",
      title: "Find a road or ward",
      setup: () => ({ selected: null }),
      body: "Search the map for a street or ward, or **Browse all roads**.",
    }),
    search({
      route: "/search",
      target: "map-did-you-mean",
      searchDemo: "linsey",
      title: "Did you mean…?",
      body: "Typos are fine: “linsey” still finds Lindsey St.",
    }),
    search({
      route: "/menu",
      target: "menu-list",
      title: "The Menu",
      body: "Now the Menu. Each row opens a group of pages: findings, how it works, crashes, data, feedback, settings, help and more.",
    }),
    search({
      route: "/menu",
      target: "menu-search",
      title: "Search the Menu",
      body: "Search by meaning, like “pothole” or “definitions”; the best matches show with why they fit.",
    }),
    search({
      route: "/chat",
      target: "chat-input",
      title: "Ask a question",
      body: "Now the Chatbot. Ask about the data or how to find something; answers link to the right page.",
    }),
    search({
      route: "/chat",
      target: "chat-questions",
      title: "Questions and New chat",
      body: "**Questions** has ideas from the data and common questions. **New chat** starts over.",
      covers: ["questions"],
    }),
    search({
      route: "/chat",
      target: "chat-history",
      title: "Your chats",
      body: "**Chats** keeps past conversations, saved to your account. Rename or delete them there.",
      needs: "account",
    }),

    // ─── Data & Updates ───
    data({
      route: "/section/findings",
      target: "menu-group-list",
      title: "Findings",
      body: "**Menu → Findings**: Key findings, the Watch list and Year by year.",
      covers: ["group:findings"],
    }),
    data({
      route: "/about/findings",
      target: "findings-list",
      title: "Key findings",
      body: "The top road in each ward first, then the over-capacity road and the watch list.",
      covers: ["findings"],
    }),
    data({
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: "Roads at or above the watch line, getting close to full. Tap one for its page.",
      covers: ["watch"],
    }),
    data({
      route: "/about/yearly",
      target: "yearly-top",
      title: "Year by year",
      body: "Pick a count year to see its top roads. It’s for comparing years only.",
      covers: ["yearly"],
    }),
    data({
      route: "/section/how-it-works",
      target: "menu-group-list",
      title: "How it works",
      body: "**Menu → How it works**: how a score is calculated, the Glossary and the ACOG capacity table.",
      covers: ["group:how-it-works", "capacity"],
    }),
    data({
      route: "/about/score",
      target: "score-steps",
      title: "How a score is calculated",
      body: "Five steps from traffic counts and crashes to a combined score.",
      covers: ["score"],
    }),
    data({
      route: "/about/score",
      target: "score-example",
      title: "A real example",
      body: "Pick a ward to see a real example of each rank and the score.",
    }),
    { ...glossaryStep, section: "Data & Updates", covers: ["glossary"] },
    data({
      route: "/road-changes",
      target: "road-changes-list",
      title: "Road changes",
      body: "**Menu → Data → Road changes** lists every road type change with **Edit**, **Undo** and **Before vs after**, and the **Capacity level** (LOS E official, LOS C what-if).",
      covers: ["/road-changes", "road-changes", "road-changes-admin"],
    }),
    data({
      route: "/section/crashes",
      target: "menu-group-list",
      title: "Crashes",
      body: "**Menu → Crashes**: crash data, crash reasons, and when and where crashes happen.",
      covers: ["group:crashes"],
    }),
    data({
      route: "/about/crashes",
      target: "crashes-cleaning",
      title: "Crash data",
      body: "How police crash reports were placed on road segments, and the crashes by segment, ward and year.",
      covers: ["crashes"],
    }),
    data({
      route: "/about/patterns",
      target: "patterns-filters",
      title: "When and where crashes happen",
      body: "Time of day, day, month, and at an intersection or along the road.",
      covers: ["patterns"],
    }),
    data({
      route: "/about/reasons",
      target: "reasons-list",
      title: "Crash reasons",
      body: "Every police-recorded crash reason, with search and ward and year filters.",
      covers: ["reasons"],
    }),
    data({
      route: "/section/data",
      target: "menu-group-list",
      title: "Data",
      body: "**Menu → Data**: what’s in the analysis, the sources, and links to the City’s interactive map and ward map.",
      covers: ["group:data", "city-map", "ward-map"],
    }),
    data({
      route: "/about/data",
      target: "data-cards",
      title: "Data in this analysis",
      body: "One card for each part of the data. Tap a card to learn more.",
      covers: ["data-in-analysis"],
    }),
    data({
      route: "/data/segments",
      target: "data-source",
      title: "A data page",
      body: "Where this data came from and how we used it.",
    }),
    data({
      route: "/about/sources",
      target: "sources-list",
      title: "Sources",
      body: "Where each data source came from, with links to the City’s Open Data.",
      covers: ["sources"],
    }),
    data({
      route: "/about/recommendations",
      target: "recommendations-list",
      title: "Our ideas: improving the data",
      body: "Our ideas for better data behind the lists: the City asked for ranked lists only.",
      covers: ["recommendations", "group:recommendations"],
    }),
    ...both(
      data,
      {
        route: "/section/update",
        target: "menu-update",
        title: "Update data",
        body: "**Menu → Update data** (City admins): **Add new data & re-rank** uploads new traffic counts or crashes and re-ranks every ward.",
        covers: ["group:update", "import"],
      },
      "update",
      "demo-update",
    ),
    ...both(
      data,
      {
        route: "/section/update",
        target: "update-tools",
        title: "Files, changes and versions",
        body: "**Data files**, **What changed last update**, **Analysis settings** and **Compare versions** side by side.",
        covers: ["files", "what-changed", "analysis", "compare-versions"],
      },
      "manage",
      "demo-manage",
    ),
    ...both(
      data,
      {
        route: "/section/update",
        target: "menu-saved",
        title: "Saved versions",
        body: "**Save current rankings** with a name, then load, rename, download or delete it later.",
        covers: ["versions"],
      },
      "manage",
      "demo-saved",
    ),
    ...both(
      data,
      {
        route: "/section/update",
        target: "update-restore",
        title: "Restore official rankings",
        body: "Goes back to the latest official rankings; it asks first. **Undo last analysis run** appears after a change.",
        covers: ["restore", "undo"],
      },
      "restore",
      "demo-restore",
    ),
    ...both(
      data,
      {
        route: "/import",
        target: "import-files",
        title: "Add new data",
        body: "Choose a new year of traffic counts or a crash export, check the preview, then press **Import**. Nothing changes until you do.",
      },
      "preview",
      "demo-import-preview",
    ),
    // Sample for everyone: the choices only exist on a real import's preview.
    data({
      route: "/tour-admin",
      params: () => ({ view: "preview" }),
      target: "demo-cleaning",
      title: "Choose what the import cleans",
      body: "**What the import cleaned** lists each change, like duplicates removed. Choose **Accept** or **Keep original** for a kind or, in **Full details**, for one row.",
    }),
    ...both(
      data,
      {
        route: "/fix-format",
        target: "fix-format-tool",
        title: "Fix file format",
        body: "Rearranges a file’s columns into the accepted layout, checks no value changed, and can suggest typo fixes.",
        covers: ["fixFormat"],
      },
      "fixformat",
      "demo-fix-format",
    ),
    ...both(
      data,
      {
        route: "/import-reports",
        target: "import-reports-list",
        title: "Import reports",
        body: "**Menu → Update data → Import reports**: every row of each import, used or not and why, with the row numbers from your file. Download it to fix your file.",
        covers: ["importReports", "/import-report"],
      },
      "importreport",
      "demo-import-report",
    ),

    // ─── Settings & Account ───
    settings({
      route: "/menu",
      target: "menu-tiles",
      title: "Quick switches",
      body: "At the top of the Menu: **Dark mode** and **Tours**.",
    }),
    settings({
      route: "/menu",
      target: "menu-account",
      title: "Account",
      body: "Everything works as a guest. Sign in to keep saved versions, chats and pins on every device.",
      covers: ["group:account", "account"],
    }),
    settings({
      route: "/section/settings",
      target: "menu-appearance",
      title: "Appearance",
      body: "**Menu → Settings**: app color, font and text size, each with a preview.",
      covers: ["group:settings", "appearance", "color", "font", "text-size"],
    }),
    settings({
      route: "/section/settings",
      target: "settings-display",
      title: "Dark mode, bold text and colorblind colors",
      body: "Switch **Dark mode**, **Bold text** and **Colorblind-friendly colors** on or off.",
      covers: ["dark", "bold-text", "colorblind"],
    }),
    settings({
      route: "/section/settings",
      target: "settings-more",
      title: "For you and Reset appearance",
      body: "Show or hide **For you** on Home. **Reset appearance** puts the default look back.",
      covers: ["for-you", "reset-appearance"],
    }),
    settings({
      route: "/account",
      target: "account-page",
      title: "Your account page",
      body: "Change your name, username, email or password, or switch accounts. Sign out and Delete account both ask first.",
      needs: "account",
    }),

    // ─── Feedback ───
    feedback({
      route: "/menu",
      target: "menu-feedback",
      title: "Send feedback to the City",
      body: "Anyone can send the City a message from **Menu → Send feedback to the City**.",
      covers: ["feedback", "group:feedback"],
    }),
    feedback({
      route: "/feedback",
      target: "feedback-form",
      title: "The feedback form",
      body: "Pick a category, add a road, a location or a pin, and up to three photos. It isn’t for emergencies.",
    }),
    feedback({
      route: "/reports",
      target: "reports-list",
      title: "My reports",
      body: "Reports you sent, with **Edit** for the first twenty minutes.",
      covers: ["group:reports"],
    }),

    // ─── Admin tools (real for admins, samples for everyone else) ───
    admin({
      route: "/menu",
      target: "menu-inbox",
      title: "The Inbox",
      body: "City admins have an **Inbox** in the Menu for feedback sent to the City. The badge counts unread messages.",
      covers: ["inbox", "group:inbox"],
      needs: "admin",
    }),
    ...both(
      admin,
      {
        route: "/inbox",
        target: "inbox-list",
        title: "Reading feedback",
        body: "Every admin sees every report. **Select** to mark, star, archive or delete; that only changes your own inbox.",
      },
      "inbox",
      "demo-inbox-list",
    ),
    admin({
      // A sample for everyone: a real message shows a real person's details.
      route: "/tour-admin",
      params: () => ({ view: "report" }),
      target: "demo-report",
      title: "Open a report",
      body: "A report shows its message, location and photos. Admins can email, share or export it to pass it along.",
      covers: ["/inbox/[id]"],
    }),
    ...both(
      admin,
      {
        route: "/section/settings",
        target: "watch-line-settings",
        title: "Watch line",
        body: watchLineToolText,
        covers: ["admin", "watch-line"],
      },
      "watch",
      "demo-watch-line",
    ),
    ...both(
      admin,
      {
        route: "/account",
        target: "finalize-data",
        title: "Finalize data and Official versions",
        body: "Admins publish checked data as the official rankings for everyone, or switch everyone to any finalized year. Each change needs a reason, with a short wait between changes.",
        covers: ["finalize", "official-versions"],
      },
      "finalize",
      "demo-finalize",
    ),
    ...both(
      admin,
      {
        route: "/about/excel",
        target: "excel-tool",
        title: "The Excel tool",
        body: "Another way to rerun the rankings, in Excel on a computer, with a walkthrough video.",
        covers: ["excel"],
      },
      "tools",
      "demo-tools",
      {
        title: "The Excel tool, Colab and Downloads",
        body: "City admins can rerun the rankings in Excel or Google Colab, and download the raw data files.",
      },
    ),
    admin({
      route: "/about/colab",
      target: "colab-steps",
      title: "Google Colab",
      body: "The steps to rebuild the rankings from the City’s data in Google Colab.",
      covers: ["colab"],
      needs: "admin",
    }),
    admin({
      route: "/about/downloads",
      target: "downloads-tools",
      title: "Downloads",
      body: "The raw files: the City count workbooks, our rankings CSV and the segment map.",
      covers: ["downloads"],
      needs: "admin",
    }),
    ...both(
      admin,
      {
        route: "/diagnostics",
        target: "diagnostics-review",
        title: "Analysis review",
        body: "Matched and unmatched records and lane checks, for checking an upload.",
      },
      "tools",
      "demo-review",
      {
        title: "Analysis review and Timeline",
        body: "Admins can check an upload’s matched and unmatched records, and read how the project went.",
      },
    ),
    admin({
      route: "/about/timeline",
      target: "timeline-list",
      title: "Timeline and lessons learned",
      body: "How the project went and what the team learned.",
      covers: ["timeline"],
      needs: "admin",
    }),

    // ─── Help & About ───
    help({
      route: "/section/help",
      target: "menu-group-list",
      title: "Help",
      body: "**Menu → Help**: the tours, **Resume tour**, chatbot tips and installing the app.",
      covers: ["group:help", "tutorial", "resume-tour"],
    }),
    help({
      route: "/",
      target: "home-buttons",
      title: "Tours and help",
      body: "The **?** button opens the tour picker; the start screen offers the Presentation tour each time you open the app. **Pause** any step, then tap **Resume tour**.",
      covers: ["/welcome", "/start"],
    }),
    help({
      route: "/section/about",
      target: "menu-group-list",
      title: "About",
      body: "**Menu → About**: the team, what’s strong and the **Landing page**, all twenty-four ward lists on one simple page.",
      covers: ["group:about", "landing", "/landing", "team-video"],
    }),
    help({
      route: "/about/strengths",
      target: "strengths-list",
      title: "What’s strong and what’s missing",
      body: "Where the data is solid and the gaps to know about.",
      covers: ["strengths"],
    }),
    help({
      route: "/about/team",
      target: "team-page",
      title: "About Norman Flow",
      body: "Who made Norman Flow and the app version. That’s the whole tour.",
      covers: ["team"],
    }),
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
      body: "Now on Rankings. Pick a ward, then a list, then tap a row for details.",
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
