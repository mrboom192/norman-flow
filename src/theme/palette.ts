/**
 * The Navy (LINGGO) app color set: navy headers and tab bar, soft lavender
 * page and tints, and gold as the single accent (selected tab, selected
 * chips, main buttons). `navy` stays the saved swatch value.
 */
export const linggo = {
  navy: "#283371",
  /** Header and tab bar navy. */
  header: "#263577",
  lavender: "#8288CF",
  lightLavender: "#E3E5F6",
  /** Page background. */
  page: "#EEF0FB",
  /** Tinted areas: icon tiles, selected rows, grouped lists. */
  tint: "#DDE0F5",
  /** Gold: only where it has meaning (the Watch list pill, the #1 badge). */
  gold: "#F2C230",
  /** The Navy accent: selected tab, chips, main buttons and switches, with navy text. */
  periwinkle: "#B9C2F2",
  orange: "#F0A040",
} as const;
/**
 * The added app colors. Deep, warm shades that sit well with the navy page
 * rather than pure web colors. Yellow and White headers use dark text;
 * the rest use white (see appColorSet in src/theme/index.ts).
 */
export const themeColors = {
  red: "#B3261E",
  // A lighter, softer orange (was #C2410C), drawn as a light header with
  // dark text, like Pink.
  orange: "#ef985e",
  yellow: "#f0ce5c",
  white: "#FFFFFF",
  black: "#111111",
  brown: "#6D4C41",
} as const;
/** App color swatches, in Menu order: [name, saved value]. */
export const appColors = [
  ["Navy", linggo.navy],
  ["Red", themeColors.red],
  ["Orange", themeColors.orange],
  ["Yellow", themeColors.yellow],
  // Darkened from #1a8f26 so white button text passes 4.5:1 (4.75).
  ["Green", "#0d7719"],
  ["Blue", "#1056c7"],
  ["Purple", "#de9bfd"],
  ["Pink", "#fa8abb"],
  ["White", themeColors.white],
  ["Brown", themeColors.brown],
  ["Black", themeColors.black],
] as const;
/** The former Orange; saved installs on it move to the softer one. */
export const formerOrange = "#C2410C";
export const defaultPrimary = linggo.navy;
/** The previous default (light pink); saved installs on it move to LINGGO. */
export const formerDefaultPrimary = "#f6b0e8";

// Use a readable foreground for both pale and saturated accent colors.
export function luminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
export function accentText(hex: string) {
  let color = hex;
  while (1.05 / (luminance(color) + 0.05) < 4.5) {
    color = `#${[1, 3, 5]
      .map((offset) =>
        Math.floor(parseInt(color.slice(offset, offset + 2), 16) * 0.9)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  }
  return color;
}

/** `color` darkened in 10% steps until it reads at `min`:1 on `background`. */
export function darkenUntil(color: string, background: string, min = 4.5) {
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  let out = color;
  for (let i = 0; i < 40 && contrast(out, background) < min; i++)
    out = `#${[1, 3, 5]
      .map((offset) =>
        Math.floor(parseInt(out.slice(offset, offset + 2), 16) * 0.9)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  return out;
}

/** A hex (#rgb, #rrggbb) or rgb()/rgba() color with its alpha multiplied by `alpha`. */
export function withAlpha(color: string, alpha: number) {
  const a = Math.max(0, Math.min(1, alpha));
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color);
  if (hex) {
    const body =
      hex[1].length === 3 ? [...hex[1]].map((ch) => ch + ch).join("") : hex[1];
    const base = hex[2] ? parseInt(hex[2], 16) / 255 : 1;
    return `#${body}${Math.round(base * a * 255)
      .toString(16)
      .padStart(2, "0")}`;
  }
  const rgb =
    /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/i.exec(
      color,
    );
  if (rgb)
    return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${(rgb[4] ? Number(rgb[4]) : 1) * a})`;
  return color;
}

/** Switch knob for an "on" track: dark on light fills (gold, yellow, near-white). */
export const toggleThumb = (track: string) =>
  /^#[0-9a-f]{6}$/i.test(track) && luminance(track) > 0.45
    ? "#171717"
    : "#FFFFFF";
