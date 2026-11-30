import { useMemo } from "react";
import { useFlow } from "../store/useFlow";
import {
  accentText,
  darkenUntil,
  defaultPrimary,
  linggo,
  luminance,
  themeColors,
} from "./palette";
export const colors = {
  background: linggo.page,
  surface: "#FFFFFF",
  primary: defaultPrimary,
  primaryText: accentText(defaultPrimary),
  primaryDeep: "#404040",
  primaryTint: "#F0F0F0",
  chipTint: "#F5F5F5",
  border: "#E5E5E5",
  divider: "#EBEBEB",
  ink: "#171717",
  // A soft navy-gray: 4.5:1 or more on white, the page and the lavender tint.
  muted: "#5B5E78",
  blue: "#2F5FB3",
  blueTint: "#F0F0F0",
  mapBlue: "#3B5BA9",
  segmentShort: "#e90017",
  segmentLong: "rgb(154, 0, 243)",
  segmentOneMile: "#4065d3",
  crashHeatColors: ["#FFF2A6", "#FDB44B", "#EF642D", "#C52223", "#780016"],
  crashMarker: "#780016",
  crashBlurPx: 2,
  heatColors: ["#84f255", "#fae55a", "#f7b044", "#D55E00", "#9f0000"],
  heatGlowLayers: [
    { width: 22, opacity: 0.06 },
    { width: 15, opacity: 0.1 },
    { width: 9, opacity: 0.18 },
  ],
  orange: "#AD5900",
  mapBackground: "#F5F5F5",
  // Ward order follows the reference map: coral, sand, lavender, indigo,
  // yellow, green, cyan and rose. Keep these stable across app themes.
  wardFills: [
    "#d5c0ec",
    "#ebf2aa",
    "#e08bad",
    "#6ad3ae",
    "#fac5ef",
    "#98E991",
    "#7bfdff",
    "#f09e52",
  ],
  wardStrokes: [
    "#c09aea",
    "#e9f484",
    "#d76e98",
    "#3ccc99",
    "#f693e2",
    "#72e968",
    "#54f7fa",
    "#f19138",
  ],
  wardFillOpacity: 0.65,
  wardStrokeWidth: 1.5,
  darkSurface: "#202020",
  darkMuted: "#B3B3B3",
  darkTint: "#2A2A2A",
  white: "#FFFFFF",
  // Grouped lists and tiles: a faint lavender-gray that stands out on both
  // the page background and white sheets (muted text still passes 4.5:1).
  dataSurface: linggo.tint,
  dataInk: "#171717",
  dataMuted: "#1C1C1C",
  // Destructive actions (reset, delete). White text passes 4.5:1 on it.
  danger: "#C62828",
  onDanger: "#FFFFFF",
  /** Red text, icons and outlines for reset/warning actions (4.5:1 or more). */
  dangerText: "#B71C1C",
  /** Yellow information banners (e.g. "needs Excel on a computer"). */
  noticeFill: "#FFF4C2",
  noticeBorder: "#E0B000",
  onNotice: "#3D2E00",
  // Heat-mode map views. V/C runs light to dark red; collisions light to
  // dark purple so the two never read as the same metric; combined uses four
  // rank tiers (top 3, 4–5, 6–10, 11+), darkest for the best ranks.
  vcScale: ["#FDE0D6", "#F4A582", "#E0603F", "#B2182B", "#67001F"],
  collisionScale: ["#EFE3F6", "#CDA5E0", "#A464C4", "#74309A", "#46105F"],
  combinedTiers: ["#67001F", "#B2182B", "#E0603F", "#F4A582"],
  unrankedRoad: "#B9B9B9",
  // Rank badges for 1st, 2nd and 3rd. Dark ink text passes 4.5:1 on all three.
  medals: ["#F2C230", "#C9CED6", "#D08A4E"],
  medalBorders: ["#B8890F", "#8E96A3", "#9A5A26"],
  // Data gaps layer: no traffic count (dashed) and collector roads (gray).
  gapNoCount: "#C2410C",
  gapCollector: "#8A8A8A",
  // V/C bar chart: under capacity (V/C below 1.0) and over capacity.
  vcUnder: "#3B5BA9",
  vcOver: "#AD5900",
  // Two-part bars (at an intersection / along the road) and their text colors.
  splitColors: ["#3B5BA9", "#AD5900"],
  onSplitColors: ["#FFFFFF", "#FFFFFF"],
  // Home data tiles, one per data page: soft lavender shades (dark ink text
  // on each), so gold stays the one accent.
  tileColors: {
    segments: "#DDE0F5",
    wards: "#E4E0F6",
    lanes: "#DCE6F6",
    traffic: "#E8E3F5",
    collisions: "#E0E2F7",
    capacity: "#E6E4F4",
  } as Record<string, string>,
  // V/C chips: blue under 1.0, red at 1.0 or above (dark text on a tint).
  vcChipUnder: "#118DFF",
  vcChipOver: "#D64550",
  // "Over capacity" caution stripes.
  cautionYellow: "#F2C230",
  cautionNavy: linggo.navy,
  /** A line above the tab bar (White only, so it shows on the light page). */
  tabBarLine: "transparent",
  /** An outline on the selected-tab pill (White only). */
  tabPillBorder: "transparent",
  /** Icon tiles beside list rows (a small rounded lavender square). */
  tileTint: linggo.tint,
  onTileTint: linggo.header,
  /** Cards: white, 20px corners, a soft navy-tinted shadow. */
  cardShadow: "0px 4px 18px rgba(38, 53, 119, 0.09)",
  // Status pills (dark text on a light fill, 4.5:1 or more).
  pillOver: "#FDE3E3",
  onPillOver: "#9B1C1C",
  pillOverBorder: "#E57373",
  pillWatch: "#FBE7A1",
  onPillWatch: "#5C4300",
  pillWatchBorder: "#E0B000",
  pillRoom: "#DDF3E4",
  onPillRoom: "#1F6B3A",
  pillRoomBorder: "#8FD0A5",
  // "No count yet": gray.
  pillNone: "#ECEDF2",
  onPillNone: "#464A5A",
  pillNoneBorder: "#B9BCC8",
  // Two-tone lavender bars (crashes per year): full years, partial year.
  barFull: "#6E75C7",
  barPartial: "#BFC3EC",
  // Coverage donut: counted segments and segments with no count yet.
  donutCounted: "#263577",
  donutMissing: "#BFC3EC",
  // Rankings controls card and text inputs.
  controlsCard: linggo.tint,
  controlsBorder: "#C9CDE8",
  inputBorder: "#C9CDE8",
  inputBorderFocused: "#8288CF",
  /** Lines between Menu sections: stronger than `divider` (between items). */
  sectionDivider: "#B4B9DE",
  // Lift for controls floating over the map.
  floatShadow: "0px 6px 20px rgba(23, 23, 23, 0.14)",
};
export { fonts } from "./fonts";
export const shape = { card: 20, pill: 999, padding: 20, gap: 22 };
/**
 * The colorblind-safe palette (Okabe-Ito). Every color the colorblind setting
 * uses comes from these eight.
 */
export const okabeIto = {
  blue: "#0072B2",
  orange: "#E69F00",
  skyBlue: "#56B4E9",
  vermillion: "#D55E00",
  yellow: "#F0E442",
  bluishGreen: "#009E73",
  reddishPurple: "#CC79A7",
  gray: "#999999",
} as const;
const cb = okabeIto;
/**
 * Colorblind-friendly map and chart colors, built only from `okabeIto`, so
 * nothing relies on red versus green:
 * - low/high splits (V/C, crash density): blue for low or under capacity,
 *   orange and vermillion for high or over capacity;
 * - rankings (collisions, combined tiers): one blue scale, light sky blue
 *   (low priority) to dark blue (top priority), using lighter and darker
 *   shades of the palette blues.
 * Text on yellow, orange and sky blue fills is dark ink (4.5:1 or more).
 */
export const colorblindColors = {
  segmentShort: cb.orange,
  segmentOneMile: cb.blue,
  segmentLong: cb.reddishPurple,
  mapBlue: cb.blue,
  vcScale: [cb.blue, cb.skyBlue, cb.orange, cb.vermillion],
  // Map lines use these four V/C colors in steps, not blends.
  vcStepped: true,
  // Light sky blue to dark blue (the two outer stops are a tint of sky blue
  // and a shade of blue, so the scale stays one hue).
  collisionScale: ["#CCE7F8", cb.skyBlue, cb.blue, "#004C78"],
  // Best tier first: top 3 darkest.
  combinedTiers: ["#004C78", cb.blue, cb.skyBlue, "#CCE7F8"],
  crashHeatColors: ["#FBF6C2", cb.yellow, cb.orange, cb.vermillion],
  heatColors: [cb.blue, cb.skyBlue, cb.orange, cb.vermillion],
  crashMarker: cb.blue,
  wardFills: [
    cb.blue,
    cb.orange,
    cb.skyBlue,
    cb.vermillion,
    cb.yellow,
    cb.bluishGreen,
    cb.reddishPurple,
    cb.gray,
  ],
  wardStrokes: [
    cb.blue,
    cb.orange,
    cb.skyBlue,
    cb.vermillion,
    cb.yellow,
    cb.bluishGreen,
    cb.reddishPurple,
    cb.gray,
  ],
  // Saturated palette colors need a lighter fill to keep roads readable.
  wardFillOpacity: 0.32,
  // Rank badges 1–3: yellow, sky blue, orange, all with dark ink text.
  medals: [cb.yellow, cb.skyBlue, cb.orange],
  medalBorders: ["#8C8400", cb.blue, cb.vermillion],
  gapNoCount: cb.vermillion,
  gapCollector: cb.gray,
  vcUnder: cb.blue,
  vcOver: cb.vermillion,
  vcChipUnder: cb.blue,
  vcChipOver: cb.vermillion,
  splitColors: [cb.blue, cb.orange],
  onSplitColors: ["#FFFFFF", "#171717"],
  // Home data tiles (dark ink text on each).
  tileColors: {
    segments: cb.reddishPurple,
    wards: cb.orange,
    lanes: cb.skyBlue,
    traffic: cb.yellow,
    collisions: cb.vermillion,
    capacity: cb.gray,
  } as Record<string, string>,
};
export function segmentLengthColor(
  lengthMi: number,
  palette: Pick<
    typeof colors,
    "segmentShort" | "segmentOneMile" | "segmentLong"
  > = colors,
) {
  let color = palette.segmentShort;
  if (0.75 <= lengthMi && lengthMi <= 1.25) color = palette.segmentOneMile;
  if (lengthMi > 1.25) color = palette.segmentLong;
  return color;
}
/** Every theme token for an app color, light or dark, with or without colorblind colors. Pure. */
export function buildTheme(
  primary: string,
  colorblind: boolean,
  dark: boolean,
) {
  const theme = {
    ...colors,
    ...(colorblind ? colorblindColors : {}),
    primary,
    primaryText: accentText(primary),
    onPrimary: luminance(primary) > 0.179 ? colors.ink : colors.white,
    ...appColorSet(primary),
    ...(dark
      ? {
          // Dark mode: a deep navy page with navy-tinted surfaces.
          background: "#121733",
          surface: "#1B2148",
          ink: colors.white,
          muted: colors.darkMuted,
          primaryText: lightenAccent(primary),
          primaryDeep: "#D4D4D4",
          primaryTint: "#2A3263",
          chipTint: "#2A3263",
          divider: "#2A3160",
          border: "#39427A",
          blueTint: "#2A3263",
          blue: "#AAC8FF",
          mapBackground: "#161B3D",
          dataSurface: "#222A55",
          floatShadow: "0px 6px 20px rgba(0, 0, 0, 0.45)",
          cardShadow: "0px 4px 18px rgba(0, 0, 0, 0.35)",
          tileTint: "#2A3263",
          onTileTint: "#DDE0F5",
          pillOver: "#4A1518",
          onPillOver: "#FFC9C9",
          pillOverBorder: "#E57373",
          pillWatch: "#3D3205",
          onPillWatch: "#FBE7A1",
          pillWatchBorder: "#C9A227",
          pillRoom: "#143322",
          onPillRoom: "#BDEBCB",
          pillRoomBorder: "#3E8E5C",
          pillNone: "#2A2F4A",
          onPillNone: "#D5D8E4",
          pillNoneBorder: "#5A6080",
          barFull: "#9AA0E0",
          barPartial: "#4A5290",
          donutCounted: "#9AA0E0",
          donutMissing: "#39427A",
          controlsCard: "#20274F",
          controlsBorder: "#39427A",
          inputBorder: "#39427A",
          inputBorderFocused: "#8288CF",
          sectionDivider: "#3F4987",
          // The light-mode red is too dark on navy surfaces.
          dangerText: "#FF8A80",
          noticeFill: "#3A3000",
          noticeBorder: "#C9A227",
          onNotice: "#FFF1B8",
        }
      : {}),
    ...themeFills(primary, dark),
  };
  // Selected-tab labels (accent text on the tint) stay at 4.5:1 in light mode.
  if (!dark)
    theme.primaryText = darkenUntil(theme.primaryText, theme.primaryTint);
  return {
    ...theme,
    /**
     * Selected outlines (border only): the accent darkened until it reads at
     * 3:1 on cards, since gold itself is too faint on white.
     */
    primaryOutline: dark
      ? lightenUntil(theme.primary, theme.surface, 3)
      : darkenUntil(theme.primary, theme.surface, 3),
  };
}
export function useTheme() {
  const dark = useFlow((s) => s.dark),
    primary = useFlow((s) => s.primary),
    colorblind = useFlow((s) => s.colorblindMode);
  return useMemo(
    () => buildTheme(primary, colorblind, dark),
    [primary, colorblind, dark],
  );
}
/**
 * Header and accent colors for the chosen app color. LINGGO uses its own set
 * (navy header, lavender strip, light-lavender tints, orange accent); other
 * colors derive a header dark enough for white text and a strip from the
 * color itself.
 */
export function appColorSet(primary: string) {
  const key = primary.toLowerCase();
  if (key === linggo.navy.toLowerCase())
    return {
      header: linggo.header,
      // Status bar / browser theme color for LINGGO.
      statusBar: linggo.header,
      // No strip: the navy header ends cleanly on the lavender page.
      headerStrip: linggo.header,
      headerStripWidth: 0,
      onHeader: colors.white,
      onHeaderMuted: linggo.lightLavender,
      primaryTint: linggo.tint,
      // Soft periwinkle is the accent (selected tab, chips, main buttons,
      // switches), with navy text and icons. Gold is kept for meaning only:
      // the Watch list pill and the #1 rank badge.
      primary: linggo.periwinkle,
      onPrimary: linggo.header,
      accent: linggo.periwinkle,
      onAccent: linggo.header,
      tabPill: linggo.periwinkle,
      onTabPill: linggo.header,
    };
  // Light headers: dark text, like the phone's own light status bar.
  if (key === themeColors.yellow.toLowerCase())
    return {
      header: themeColors.yellow,
      statusBar: themeColors.yellow,
      headerStrip: "#B8860B",
      headerStripWidth: 4,
      onHeader: colors.ink,
      onHeaderMuted: "#4A3A08",
      primaryTint: "#FBF0C9",
      accent: "#8A5A00",
      onAccent: colors.white,
      // A dark pill on the light header, with white icons.
      tabPill: "#5C4300",
      onTabPill: colors.white,
    };
  if (key === themeColors.white.toLowerCase())
    return {
      header: colors.white,
      statusBar: colors.white,
      // A thin gray line so the white header (and the white tab bar, see
      // tabBarLine) stand out from the light page.
      headerStrip: "#C4C7D2",
      headerStripWidth: 1,
      tabBarLine: "#C4C7D2",
      onHeader: colors.ink,
      onHeaderMuted: colors.muted,
      primaryTint: "#E8E9EF",
      accent: "#2B2F3A",
      onAccent: colors.white,
      // Light gray with black icons, outlined so it shows on white.
      tabPill: "#E4E6EC",
      onTabPill: colors.ink,
      tabPillBorder: "#80869A",
    };
  if (key === themeColors.black.toLowerCase())
    return {
      header: themeColors.black,
      statusBar: themeColors.black,
      headerStrip: "#4A4A4A",
      headerStripWidth: 4,
      onHeader: colors.white,
      onHeaderMuted: "#C9C9C9",
      primaryTint: "#E6E6E6",
      accent: "#3A3A3A",
      onAccent: colors.white,
      // A light pill on the black header, with dark icons.
      tabPill: "#E6E6E6",
      onTabPill: colors.ink,
    };
  // Orange is soft and light: a light orange header with dark text and icons.
  if (key === themeColors.orange.toLowerCase())
    return {
      header: primary,
      statusBar: primary,
      headerStrip: primary,
      headerStripWidth: 0,
      onHeader: colors.ink,
      onHeaderMuted: "#4A2A0C",
      primaryTint: "#FDEBDC",
      accent: "#9A4A0E",
      onAccent: colors.white,
      tabPill: "#9A4A0E",
      onTabPill: colors.white,
    };
  // Pink is light: a light pink header with dark text and icons.
  if (key === "#f6b0e8")
    return {
      header: primary,
      statusBar: primary,
      headerStrip: primary,
      headerStripWidth: 0,
      onHeader: colors.ink,
      onHeaderMuted: "#4A2140",
      primaryTint: "#FCE6F7",
      accent: "#8E2F78",
      onAccent: colors.white,
      tabPill: "#8E2F78",
      onTabPill: colors.white,
    };
  // Dark enough that both white and the light-gray secondary text read at
  // 4.5:1 or better.
  let header = accentText(primary);
  while ((luminance("#E6E6E6") + 0.05) / (luminance(header) + 0.05) < 4.5)
    header = `#${[1, 3, 5]
      .map((i) =>
        Math.floor(parseInt(header.slice(i, i + 2), 16) * 0.9)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  return {
    header,
    statusBar: header,
    headerStrip: luminance(primary) > 0.18 ? primary : lightenAccent(primary),
    headerStripWidth: 4,
    onHeader: colors.white,
    onHeaderMuted: "#E6E6E6",
    accent: primary,
    onAccent: luminance(primary) > 0.179 ? colors.ink : colors.white,
    // The selected tab: a light tint of the color on the dark header, with
    // dark icons and label.
    tabPill: tint(primary, 0.72),
    onTabPill: colors.ink,
  };
}

/** `color` mixed with white in steps until it reads at `min`:1 on `background`. */
function lightenUntil(color: string, background: string, min: number) {
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  let out = color;
  for (let i = 1; i <= 10 && contrast(out, background) < min; i++)
    out = tint(color, i / 10);
  return out;
}

/** `hex` mixed with white (`amount` 0–1 of white). */
function tint(hex: string, amount: number) {
  return `#${[1, 3, 5]
    .map((offset) =>
      Math.round(
        parseInt(hex.slice(offset, offset + 2), 16) * (1 - amount) +
          255 * amount,
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** True when the header uses dark text (Yellow, White): dark status bar icons. */
export const lightHeader = (primary: string) =>
  appColorSet(primary).onHeader !== colors.white;

/**
 * Accent fills (buttons, selected chips and tabs, switches) for colors whose
 * own value would vanish: White fills with charcoal on light pages, and
 * White and Black fill with near-white on dark pages.
 */
function themeFills(primary: string, dark: boolean) {
  const key = primary.toLowerCase();
  if (key === themeColors.white.toLowerCase())
    return dark
      ? { primary: "#F2F2F2", onPrimary: colors.ink, primaryText: "#F2F2F2" }
      : { primary: "#2B2F3A", onPrimary: colors.white, primaryText: "#2B2F3A" };
  if (key === themeColors.black.toLowerCase())
    return dark
      ? {
          primary: "#F2F2F2",
          onPrimary: colors.ink,
          primaryText: "#F2F2F2",
          headerStrip: "#3A3A3A",
        }
      : {
          primary: themeColors.black,
          onPrimary: colors.white,
          primaryText: themeColors.black,
        };
  return {};
}
function lightenAccent(hex: string) {
  return `#${[1, 3, 5]
    .map((offset) =>
      Math.round(parseInt(hex.slice(offset, offset + 2), 16) * 0.4 + 255 * 0.6)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
export const format = (n: number | undefined | null, decimals?: number) =>
  n == null
    ? "N/A"
    : decimals !== undefined
      ? n.toFixed(decimals)
      : n.toLocaleString("en-US");
