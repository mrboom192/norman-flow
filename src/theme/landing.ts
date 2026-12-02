/**
 * The /landing page's own look (December 2, 2026): the LINGGO navy theme on a
 * light page, with dark navy buttons. Applied only inside /landing through
 * `ThemeOverride` (`landing: true`), so the app's colors never change.
 *
 * Light: a very light page, white cards with a soft gray border, a white
 * header with navy text and icons, and solid navy main buttons with white
 * text. Unselected buttons and chips are white with a navy border and navy
 * text. Dark: the app's dark navy page, still with navy buttons (a lighter
 * navy so white text and the button edge both show on the dark page).
 * Status pills and rank-change colors are the theme's own.
 */
export const landingColors = {
  light: {
    page: "#F6F7FB",
    card: "#FFFFFF",
    cardBorder: "#E3E6EF",
    navy: "#263577",
    navyPressed: "#1A2558",
    ink: "#161A33",
    muted: "#4D5270",
    tint: "#E8EBF7",
  },
  dark: {
    navy: "#3A4BA8",
    navyPressed: "#2C3A8C",
    edge: "#9AA6EC",
    text: "#C7CEF5",
  },
} as const;

/** Landing-only tokens over a theme built for Navy. */
export function landingTheme<T extends Record<string, unknown>>(base: T, dark: boolean): T {
  if (dark) {
    const d = landingColors.dark;
    return {
      ...base,
      primary: d.navy,
      accent: d.navy,
      onPrimary: "#FFFFFF",
      onAccent: "#FFFFFF",
      primaryPressed: d.navyPressed,
      primaryOutline: d.edge,
      primaryText: d.text,
      outlineBorder: d.edge,
      outlineFill: base.surface,
      outlineText: d.text,
      cardBorder: base.border,
    };
  }
  const l = landingColors.light;
  return {
    ...base,
    background: l.page,
    surface: l.card,
    border: l.cardBorder,
    divider: l.cardBorder,
    dataSurface: l.page,
    controlsCard: l.page,
    controlsBorder: l.cardBorder,
    header: l.card,
    statusBar: l.card,
    onHeader: l.navy,
    onHeaderMuted: l.muted,
    ink: l.ink,
    muted: l.muted,
    primary: l.navy,
    accent: l.navy,
    onPrimary: "#FFFFFF",
    onAccent: "#FFFFFF",
    primaryPressed: l.navyPressed,
    primaryOutline: l.navy,
    primaryText: l.navy,
    primaryTint: l.tint,
    chipTint: l.tint,
    cardShadow: "0px 2px 10px rgba(38, 53, 119, 0.06)",
    outlineBorder: l.navy,
    outlineFill: l.card,
    outlineText: l.navy,
    cardBorder: l.cardBorder,
  };
}
