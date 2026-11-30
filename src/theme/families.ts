// A full color set ("family") for each app color, built from one hue the way
// the Navy (LINGGO) set is: the header color itself, a very light page, a
// light tint for cards and grouped lists, a soft accent for selected items,
// and readable text on each. White and Black use neutral grays. Pure, so
// tests can check every family.
import { linggo, luminance, themeColors } from "./palette";

/** Dark text on light headers and accents. */
export const lightHeaderInk = "#2A1A22";

export type ColorFamily = {
  /** The bars (header, tab bar, desktop sidebar): the color itself. */
  header: string;
  onHeader: string;
  onHeaderMuted: string;
  /** Page background, very light. */
  page: string;
  /** Cards' grouped lists, icon tiles, controls: light. */
  tint: string;
  /** Selected tab, chips, main buttons and switches: a soft middle shade. */
  accent: string;
  onAccent: string;
  /** A dark shade of the hue: text on tints, links, the dark tab pill. */
  deep: string;
  /** Muted text that passes 4.5:1 on the page, tint and white. */
  muted: string;
  /** Input and controls outlines. */
  border: string;
  borderFocused: string;
  sectionDivider: string;
  barFull: string;
  barPartial: string;
  /** Six soft shades for the data cards. */
  tiles: string[];
  shadowRgb: string;
  dark: {
    page: string;
    surface: string;
    raised: string;
    tint: string;
    divider: string;
    border: string;
    controls: string;
    sectionDivider: string;
    map: string;
    onTint: string;
    bar: string;
    barPartial: string;
  };
};

export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** White or the dark ink, whichever reads better on `fill` (4.5:1 or more). */
export function textOn(fill: string, dark = lightHeaderInk) {
  return contrast("#FFFFFF", fill) >= contrast(dark, fill) ? "#FFFFFF" : dark;
}

/** True when a color takes dark text (decided by contrast, not brightness). */
export const isLightColor = (hex: string) => textOn(hex) !== "#FFFFFF";

function hexToHsl(hex: string) {
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  );
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r
      ? ((g - b) / d + (g < b ? 6 : 0)) * 60
      : max === g
        ? ((b - r) / d + 2) * 60
        : ((r - g) / d + 4) * 60;
  return { h, s, l };
}

export function hsl(h: number, s: number, l: number) {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** `color` darkened in steps until it reads at `min`:1 on every background. */
function darkEnough(h: number, s: number, l: number, on: string[], min = 4.5) {
  let out = hsl(h, s, l);
  for (let x = l; x > 0 && on.some((b) => contrast(out, b) < min); x -= 0.02)
    out = hsl(h, s, x);
  return out;
}

/** The dark-mode tint: as light as it can be while gray text still reads. */
function darkTint(h: number, s: number) {
  let l = 0.23;
  while (l > 0.12 && contrast("#B3B3B3", hsl(h, s, l)) < 4.6) l -= 0.01;
  return hsl(h, s, l);
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

const navyFamily: ColorFamily = {
  header: linggo.header,
  onHeader: "#FFFFFF",
  onHeaderMuted: linggo.lightLavender,
  page: linggo.page,
  tint: linggo.tint,
  accent: linggo.periwinkle,
  onAccent: linggo.header,
  deep: linggo.header,
  muted: "#5B5E78",
  border: "#C9CDE8",
  borderFocused: linggo.lavender,
  sectionDivider: "#B4B9DE",
  barFull: "#6E75C7",
  barPartial: "#BFC3EC",
  tiles: ["#DDE0F5", "#E4E0F6", "#DCE6F6", "#E8E3F5", "#E0E2F7", "#E6E4F4"],
  shadowRgb: "38, 53, 119",
  dark: {
    page: "#121733",
    surface: "#1B2148",
    raised: "#222A55",
    tint: "#2A3263",
    divider: "#2A3160",
    border: "#39427A",
    controls: "#20274F",
    sectionDivider: "#3F4987",
    map: "#161B3D",
    onTint: "#DDE0F5",
    bar: "#9AA0E0",
    barPartial: "#4A5290",
  },
};

const cache = new Map<string, ColorFamily>();

/** The full color set for an app color (any #rrggbb). */
export function colorFamily(primary: string): ColorFamily {
  const key = primary.toLowerCase();
  if (key === linggo.navy.toLowerCase()) return navyFamily;
  const hit = cache.get(key);
  if (hit) return hit;
  const { h, s } = hexToHsl(key);
  // White, Black and other grays: neutral gray pages and tints.
  const neutral =
    s < 0.08 ||
    key === themeColors.white.toLowerCase() ||
    key === themeColors.black.toLowerCase();
  const ls = neutral ? 0 : clamp(s, 0.45, 0.85); // light shades
  const ms = neutral ? 0 : clamp(s, 0.4, 0.75); // middle shades
  const page = neutral ? "#F3F4F6" : hsl(h, ls, 0.965);
  const tint = neutral ? "#E6E7EB" : hsl(h, ls, 0.915);
  const accent = neutral ? "#D5D7DD" : hsl(h, ms, 0.8);
  const deep = neutral
    ? "#2A2C33"
    : darkEnough(h, clamp(s, 0.35, 0.6), 0.24, [tint, accent, page, "#FFFFFF"]);
  const onHeader = textOn(key);
  const lightBar = onHeader !== "#FFFFFF";
  const onHeaderMuted = lightBar
    ? neutral
      ? "#4A4D57"
      : darkEnough(h, clamp(s, 0.35, 0.6), 0.28, [key])
    : (["#E6E6E6", "#F2F2F2", "#FFFFFF"].find((c) => contrast(c, key) >= 4.5) ??
      "#FFFFFF");
  const muted = neutral
    ? "#555862"
    : darkEnough(h, 0.16, 0.4, [page, tint, "#FFFFFF"]);
  const ds = neutral ? 0 : clamp(s * 0.5, 0.2, 0.42); // dark-mode saturation
  const family: ColorFamily = {
    // The chosen shade itself, never darkened.
    header: primary,
    onHeader,
    onHeaderMuted,
    page,
    tint,
    accent,
    onAccent: textOn(accent, deep),
    deep,
    muted,
    border: neutral ? "#C8CAD1" : hsl(h, ms * 0.6, 0.84),
    borderFocused: neutral ? "#80869A" : hsl(h, ms * 0.6, 0.62),
    sectionDivider: neutral ? "#B9BCC6" : hsl(h, ms * 0.6, 0.78),
    barFull: neutral ? "#7A7E8A" : hsl(h, ms * 0.7, 0.58),
    barPartial: neutral ? "#C9CBD2" : hsl(h, ms * 0.7, 0.84),
    tiles: neutral
      ? ["#E6E7EB", "#E9EAEE", "#E3E5EA", "#ECECEF", "#E5E6EA", "#E8E8EC"]
      : [0, 6, -6, 10, -3, 3].map((dh, i) =>
          hsl(
            (h + dh + 360) % 360,
            ls,
            [0.915, 0.92, 0.91, 0.925, 0.912, 0.918][i],
          ),
        ),
    shadowRgb: [1, 3, 5]
      .map((i) => parseInt(deep.slice(i, i + 2), 16))
      .join(", "),
    dark: {
      page: hsl(h, ds, 0.1),
      surface: hsl(h, ds, 0.15),
      raised: hsl(h, ds, 0.19),
      tint: darkTint(h, ds),
      divider: hsl(h, ds, 0.2),
      border: hsl(h, ds, 0.31),
      controls: hsl(h, ds, 0.17),
      sectionDivider: hsl(h, ds, 0.35),
      map: hsl(h, ds, 0.12),
      onTint: neutral ? "#E6E7EB" : hsl(h, ls, 0.88),
      bar: neutral ? "#B5B8C2" : hsl(h, ms, 0.72),
      barPartial: hsl(h, ds, 0.36),
    },
  };
  cache.set(key, family);
  return family;
}
