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

export const tourSteps: Record<TourMode, readonly TourStep[]> = {
  short: [
    {
      route: "/",
      target: "home-map",
      title: "Start on Home",
      body: "Open the map from the preview. The tiles show what data is loaded and link to sources and key numbers.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Find the rankings you need",
      body: "Use the Ward button to choose a ward or Citywide, and the Ranking button to switch between Collisions, V/C ratio and Combined. Open a road row for its details, or use the download button for a PDF or an Excel workbook.",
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
      body: "Run the Norman Flow Excel tool or Colab notebook, then use Add new data & re-rank to import its results. Find files, settings and Replay tutorial here in Menu.",
    },
  ],
  detailed: [
    {
      route: "/",
      target: "home-stats",
      title: "Home at a glance",
      body: (ctx) =>
        `The three tiles count the loaded data: ${n(ctx.ranked)} ranked roads, ${ctx.overCapacity.length} over capacity and ${ctx.watchList} on the watch list. Tap a tile to open that list.`,
    },
    {
      route: "/",
      target: "home-map",
      title: "Open the full map",
      body: "The preview shows the study roads and ward boundaries. The expand button opens the interactive map; the layers button opens its data layers.",
    },
    {
      route: "/",
      target: "home-data",
      title: "Check the active dataset",
      body: "Home says which data is loaded and when it was updated. Each tile opens a page about road segments, wards, lanes, traffic counts, collisions or road capacity.",
    },
    {
      route: "/data/segments",
      target: "data-source",
      title: "Read the sources and methods",
      body: "Each data page explains where its inputs came from, how the analysis used them and what the loaded files contain, with links to the files.",
    },
    {
      route: "/search",
      target: "map-search",
      title: "Find a road or ward",
      body: "Search by street name or ward. Misspelled? “Did you mean…?” suggests the closest roads, and Browse all roads lists every road A to Z.",
    },
    {
      route: "/search",
      target: "map-modes",
      title: "Change the basemap",
      body: "The button at the top right opens Basemap settings: Map for streets, or Satellite for aerial imagery with or without labels.",
    },
    {
      route: "/search",
      target: "map-tools",
      title: "Layers, filters, zoom and reset",
      body: "Data layers turns each layer on or off and sets its order, opacity and thickness. On the Ward boundaries card, Ward names turns the “Ward 1” to “Ward 8” labels on or off and Ward colors turns the shading on or off. The filter button narrows the roads by ward, ranking, watch list, traffic count, collisions, lane type and crash years. Use plus and minus to zoom, and Reset view to clear everything.",
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Heat layers for the rankings",
      body: "Turn on Combined ranking, V/C ratio or Collisions to color the ranked roads; a dark outline marks over capacity. Focus a ward under Ward boundaries to see that ward’s top five. The legend explains every color.",
      mapView: { layers: { combined: true } },
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Crash hotspots",
      body: "Crash hotspots shows where crashes were placed. Its options pick a year range or show individual crash locations, and numbered markers show the segments with the most crashes.",
      mapView: { layers: { hotspots: true } },
    },
    {
      route: "/search",
      target: "map-summary",
      title: "Tap a segment or a ward",
      body: "Tap a road for a card with its V/C, crashes and ranks, then View details for its road page. Tap inside a ward for its counts and a shortcut to its rankings.",
    },
    {
      route: "/ranks",
      target: "ranks-wards",
      title: "Pick a ward",
      body: "The Ward button picks any of the eight wards or Citywide. A segment on a ward border is ranked in every ward it touches.",
    },
    {
      route: "/ranks",
      target: "ranks-metrics",
      title: "V/C, collisions and combined",
      body: "V/C is a segment’s highest daily count divided by its ACOG capacity. Collisions counts the crashes on the segment. Combined adds the V/C rank and the collision rank, lowest first.",
    },
    {
      route: "/ranks",
      target: "ranks-sort",
      title: "Search and sort",
      body: "Search narrows the list by road name. Sort changes the display order (final rank, V/C, collisions, traffic, lanes or A to Z) without changing anyone’s rank. A dot marks a changed setting; each sheet has Reset.",
    },
    {
      route: "/ranks",
      target: "ranks-first",
      title: "Rows, ties and status",
      body: "Ties share a rank and show “(tie)”. Each row has a status pill: Over capacity, Watch list or Room to spare. Tap the row for its road page, or the arrow to expand it here.",
    },
    {
      route: "/ranks",
      target: "ranks-export",
      title: "Download the list",
      body: "The download button saves the list as a PDF, or the ward or all wards as an Excel workbook with segment data and run details.",
    },
    {
      route: "/road",
      params: topRoad,
      target: "road-now",
      title: "A road’s page",
      body: (ctx) =>
        `This is ${ctx.topCombined[0] ?? "a ranked road"}, #1 citywide on the combined list. Now shows its V/C, crashes, highest traffic count and LOS E capacity; below are its ranks citywide and in each ward.`,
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
      body: "Crashes per year, then the top police-recorded crash reasons and a link to How crashes happen for this road. After an import, Menu → What changed last update shows which roads moved.",
    },
    {
      route: "/about/patterns",
      target: "patterns-filters",
      title: "How crashes happen",
      body: "What police recorded on the reports: reasons, time of day, day of week, month and season, intersection or along the road, and the trend by year. Choose Citywide or a ward and a year. Every chart has a table view.",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "The watch list",
      body: `Over capacity (V/C 1.0 or more) is marked with a red pill. Roads from ${watchLineLabel} to 1.0 are close to capacity, and an early-warning group sits just below.`,
    },
    {
      route: "/chat",
      target: "chat-input",
      title: "Ask the chatbot",
      body: "Tap Questions for common questions, or ask about a road, ward or method. Roads in an answer link to their page, Rankings and the map.",
    },
    {
      route: "/about/glossary",
      target: "glossary-search",
      title: "The glossary",
      body: "Every term in plain English, A to Z. Search, filter by topic, or jump with the letter bar.",
    },
    {
      route: "/menu",
      target: "menu-resources",
      title: "Resources",
      body: "The Excel tool, ACOG capacities, downloads and the City maps live here.",
    },
    {
      route: "/menu",
      target: "menu-data",
      title: "Upload, restore and what changed",
      body: "Add new data & re-rank imports new results. Restore original rankings goes back to the FY26 data that came with the app (it offers to save first). What changed last update lists the roads that moved.",
    },
    {
      route: "/import",
      target: "import-files",
      title: "Import new results",
      body: "Choose the results from the Excel tool or Colab notebook. You’ll see a preview of what changes before anything is saved.",
    },
    {
      route: "/menu",
      target: "menu-saved",
      title: "Saved versions",
      body: "Save the current rankings under a name, load or download a version, or open a saved file. Signed in, versions sync across devices.",
    },
    {
      route: "/menu",
      target: "menu-appearance",
      title: "Settings",
      body: "Change the text size, font, bold text, dark mode, colorblind-friendly colors and the app color.",
    },
    {
      route: "/menu",
      target: "menu-account",
      title: "Your account",
      body: "Sign in to keep saved versions across devices, or sign out. Everything else works without an account.",
    },
  ],
  presentation: [
    {
      route: "/",
      target: "home-stats",
      title: "Why we’re here",
      body: (ctx) =>
        `To rank every ward’s roads for the bond elections: ${ctx.wards} wards × 3 lists (V/C, collisions and combined) = ${ctx.wards * 3} ranked lists.`,
    },
    {
      route: "/about/sources",
      target: "sources-list",
      title: "The data",
      body: (ctx) =>
        `${ctx.countYearCount} years of ACOG traffic counts (${ctx.countYears}), police crash reports from ${ctx.crashYears ? `${ctx.crashYears.first} to ${ctx.crashYears.last}` : "the City"}, the ACOG capacity table and the City Council ward maps.`,
    },
    {
      route: "/about/crashes",
      target: "crashes-cleaning",
      title: "Cleaning",
      body: (ctx) =>
        [
          ctx.cleaning
            ? `${n(ctx.cleaning.raw)} crash reports → ${n(ctx.cleaning.placed)} placed on a road segment (${ctx.cleaning.percent}%).`
            : "",
          `${n(ctx.countRows.rows)} count rows → ${n(ctx.countRows.used)} used; ${ctx.streetNames.spellings} street spellings merged into ${ctx.streetNames.roads} roads.`,
        ]
          .filter(Boolean)
          .join(" "),
    },
    {
      route: "/data/segments",
      target: "data-source",
      title: "Segments",
      body: (ctx) =>
        `${n(ctx.segments)} segments on ${ctx.roads} roads, about ${ctx.medianMiles.toFixed(1)} mile each. ${n(ctx.ranked)} are ranked; ${n(ctx.noCount)} have no count yet.`,
    },
    {
      route: "/data/capacity",
      target: "data-source",
      title: "V/C",
      body: "V/C is a segment’s highest traffic count divided by its ACOG capacity. 1.0 or more means over capacity.",
    },
    {
      route: "/about/score",
      target: "score-steps",
      title: "Collisions and combined",
      body: "Collisions counts the crashes on each segment. Combined adds the V/C rank and the collision rank; the lowest score ranks first.",
    },
    {
      route: "/about/watch",
      target: "watch-over",
      title: "Findings",
      body: (ctx) =>
        [
          ctx.overCapacity.length === 1
            ? `${ctx.overCapacity[0]} is the only road over capacity.`
            : ctx.overCapacity.length
              ? `${ctx.overCapacity.length} roads are over capacity: ${joinList(ctx.overCapacity)}.`
              : "No road is over capacity.",
          ctx.topCombined.length
            ? `${joinList(ctx.topCombined)} ${ctx.topCombined.length === 1 ? "is" : "share"} #1 citywide.`
            : "",
          `The watch list is the ${ctx.watchList} road${ctx.watchList === 1 ? "" : "s"} at V/C ${watchLineLabel} or higher.`,
        ]
          .filter(Boolean)
          .join(" "),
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
      route: "/about/downloads",
      target: "downloads-tools",
      title: "Tools",
      body: "The Excel tool, this app, the segment map (Final_Segments.kmz for Google Earth) and the Colab guide, all on this page.",
    },
  ],
};

export function getTourStep(tour: ActiveTour | null) {
  return tour ? tourSteps[tour.mode][tour.step] : undefined;
}

export const stepText = (text: Text, ctx: TourContext) =>
  typeof text === "function" ? text(ctx) : text;
