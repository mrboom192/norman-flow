// Text for the "Data in this analysis" detail pages (Home → tap a tile).
// Edit the wording here; layout lives in src/app/data/[topic].tsx.
// Key numbers are computed live from the loaded data (src/analysis/dataStats.ts),
// so they stay correct after an import; only their labels are set here.
import type { StatId } from "../analysis/dataStats";

export type DataPage = {
  id: string;
  title: string;
  /** The live number and label on this page's Home tile. */
  /**
   * `detail` is a small note under the number; {statId} placeholders are
   * filled from the loaded data (fillStats).
   */
  tile: { stat: StatId; label: string; detail?: string };
  whatItIs: string;
  whereFrom: string;
  howUsed: string[];
  keyNumbers: { label: string; stat: StatId }[];
  /** Bundled files by name; "acog-pdf" is the ACOG capacity PDF. */
  files: string[];
  /** Files shown in titled groups instead of one "Files" list. */
  fileGroups?: { title: string; files: string[] }[];
  /** A related "About this analysis" page. */
  more?: {
    label: string;
    href: "/about/crashes" | "/about/score" | "/about/sources";
  };
};

export const dataPages: DataPage[] = [
  {
    id: "segments",
    title: "Road segments",
    tile: {
      stat: "segments",
      label: "Road segments",
      detail: "{roads} main roads, about {milesWhole} miles in all.",
    },
    whatItIs: "Segments of Norman’s arterial roads used in the analysis.",
    whereFrom:
      "The City of Norman street centerline map (maps.normanok.gov), which includes lane counts and one-way roads.",
    howUsed: [
      "The City asked for segments of about one mile, so each segment can have its own traffic count, crash count and ward. We cut each road only at real intersections with major roads, and where the number of lanes changes (2 to 4 lanes), as the City asked. We picked the cuts that came closest to one mile. Norman’s major streets are about a mile apart, but not exactly, so most segments are 0.97–1.03 miles.",
      "Why 0.75–1.25 miles is “about a mile”: we treat anything within a quarter mile of one mile as standard (blue). Shorter segments (red) usually happen where a road ends or two major roads are close together. Longer ones (purple) are rural stretches with no major cross street. The colors are labels only; they don’t affect rankings.",
    ],
    keyNumbers: [
      { label: "Segments", stat: "segments" },
      { label: "Arterial roads", stat: "roads" },
      { label: "Total miles", stat: "miles" },
      { label: "Median length", stat: "medianLength" },
      { label: "Standard (0.75–1.25 mi)", stat: "standardSegments" },
      { label: "Short (under 0.75 mi)", stat: "shortSegments" },
      { label: "Long (over 1.25 mi)", stat: "longSegments" },
      { label: "Ranked", stat: "rankedSegments" },
    ],
    files: ["norman_segments.geojson", "Final_Segments.kmz"],
  },
  {
    id: "wards",
    title: "City Council wards",
    tile: {
      stat: "wards",
      label: "City Council wards",
      detail:
        "{boundarySegments} segments cross a ward line and count in each ward they touch.",
    },
    whatItIs: "The 8 City Council ward boundaries.",
    whereFrom: "The City of Norman’s council ward map.",
    howUsed: [
      "A segment counts in a ward if at least 0.1 mile of it lies in or along that ward, so segments on a ward line appear in both wards, as the City asked. Each ward is ranked on its own.",
    ],
    keyNumbers: [
      { label: "Wards", stat: "wards" },
      { label: "Segments in more than one ward", stat: "boundarySegments" },
    ],
    files: ["norman_wards.geojson"],
  },
  {
    id: "lanes",
    title: "Lane counts",
    tile: {
      stat: "aerialCheckSegments",
      label: "Segments using team lane checks",
      detail:
        "Lanes checked on aerial images and Street View where City data didn’t match the road today.",
    },
    whatItIs:
      "The number of through lanes on each segment, which sets its road type and capacity.",
    whereFrom: "The City of Norman street centerline data.",
    howUsed: [
      "The team checked 38 locations on aerial images and Street View, and those checks replace the City value where they differ.",
    ],
    keyNumbers: [
      { label: "Lanes from a team aerial check", stat: "aerialChecks" },
    ],
    files: ["norman_flow_rankings.csv"],
  },
  {
    id: "traffic",
    title: "Traffic counts",
    tile: {
      stat: "segmentsWithCount",
      label: "Segments with traffic counts",
      detail:
        "{rankedSegments} are ranked. {collectorRoads} are collector roads the City asked us to leave out.",
    },
    whatItIs:
      "Daily traffic volumes (vehicles per day, both directions) at City count stations.",
    whereFrom: "City/ACOG traffic counts for FY19, FY21, FY23, FY25 and FY26.",
    howUsed: [
      "Each segment uses its highest count across those years. Collector-road counts are left out, as the City asked.",
    ],
    keyNumbers: [
      { label: "Segments with a usable count", stat: "segmentsWithCount" },
      { label: "No usable count", stat: "noCount" },
      { label: "Collector roads left out", stat: "collectorRoads" },
    ],
    files: ["norman_flow_rankings.csv"],
    fileGroups: [
      {
        title: "Original City data",
        files: [
          "ACOG FY19.xlsx",
          "ACOG FY21.xlsx",
          "ACOG FY23.xlsx",
          "ACOG FY25.xlsx",
          "ACOG FY26.xlsx",
        ],
      },
      { title: "Our results", files: ["norman_flow_rankings.csv"] },
    ],
  },
  {
    id: "collisions",
    title: "Collisions",
    tile: {
      stat: "collisionsOnRanked",
      label: "Collisions on ranked segments",
      detail:
        "Crashes on the {rankedSegments} ranked segments. {crashPointsOnSegments} crashes were placed on all {segments} segments.",
    },
    whatItIs:
      "Crashes reported to Norman police from January 1, 2016 to August 11, 2026.",
    whereFrom: "City of Norman police crash records (23,595 records).",
    howUsed: [
      "Duplicates, parking-lot crashes and crashes with no usable location are removed first. Each crash is then placed on a road segment: a crash at an intersection counts for both roads that meet there, and a crash some distance from an intersection is moved along its own street.",
      "The app doesn’t analyze crash causes or severity, as the City asked.",
    ],
    keyNumbers: [
      { label: "Crashes with a usable location", stat: "crashPoints" },
      { label: "Placed on a road segment", stat: "crashPointsOnSegments" },
      { label: "Years", stat: "crashYears" },
      { label: "Collisions on ranked segments", stat: "collisionsOnRanked" },
    ],
    files: ["norman_crash_points.geojson"],
    more: {
      label: "See crash data by segment, ward and year",
      href: "/about/crashes",
    },
  },
  {
    id: "capacity",
    title: "Road capacity (ACOG LOS E)",
    tile: {
      stat: "facilities",
      label: "Road types (LOS E)",
      detail:
        "Road types used for capacity: 10 from the ACOG table plus the City’s 3-lane value.",
    },
    whatItIs: "How many vehicles per day each type of road can carry (LOS E).",
    whereFrom:
      "The ACOG 2025 plan’s network capacity table, plus the City of Norman’s 3-lane value of 18,900 (17,100 + 1,800).",
    howUsed: [
      "V/C = highest traffic count ÷ capacity. 1.0 or more means the road carries more traffic than its capacity.",
    ],
    keyNumbers: [
      { label: "Road types in the table", stat: "facilities" },
      { label: "Ranked segments over capacity", stat: "overCapacity" },
    ],
    files: ["acog-pdf"],
    more: { label: "How a score is calculated", href: "/about/score" },
  },
];

/** Fills {statId} placeholders; a missing stat shows as N/A. */
export function fillStats(
  text: string,
  stats: Partial<Record<StatId, string>>,
) {
  return text.replace(
    /\{(\w+)\}/g,
    (_m, id: string) => stats[id as StatId] ?? "N/A",
  );
}
