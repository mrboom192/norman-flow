// City of Norman pages opened from Menu → Data. Both are the exact maps
// linked from normanok.gov/residents-visitors/city-maps ("Open Interactive
// Map" and "Explore Ward Map"), checked November 29, 2026.
export const cityLinks = {
  /** General interactive map (aerials and the City's GIS layers). */
  interactiveMap:
    "https://experience.arcgis.com/experience/6762fde1f2fc4912aa6968fc5364289d",
  /** Interactive City Council ward map (wards as drawn in 2022). */
  wardMap:
    "https://experience.arcgis.com/experience/123a997164fb4e3bbcdd4120d8e7560c/",
  /** The City page that lists both maps. */
  cityMaps: "https://www.normanok.gov/residents-visitors/city-maps",
  /** City of Norman Open Data (ArcGIS Hub) home page. */
  openData: "https://norman-gis-open-data-normanok.hub.arcgis.com/",
  /** Council Wards, on City of Norman Open Data. */
  councilWards:
    "https://norman-gis-open-data-normanok.hub.arcgis.com/datasets/6cc446cda3074f46a9bef86eb471160f_1/explore?location=35.218267%2C-97.393188%2C12",
  /** Street centerlines with lanes, on City of Norman Open Data. */
  centerlines:
    "https://norman-gis-open-data-normanok.hub.arcgis.com/datasets/c49151dc955e46c8917c4b35f2759980/explore?location=35.235520%2C-97.396421%2C11",
};

/** The label for links to City of Norman Open Data. */
export const openDataLabel = "View on City of Norman Open Data";

/** The public Norman Flow website, for shared links from the phone apps. */
export const siteUrl = "https://normanflow.netlify.app";
