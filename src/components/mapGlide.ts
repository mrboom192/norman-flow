// Timing and steps for the map's zoom (the + / − buttons, double-click,
// glides to a ward or a road). Pure, so tests don't load the map.

/** 0 to 1 over a 220 ms glide, never outside that range. */
export const glideProgress = (now: number, start: number) =>
  Math.min(1, Math.max(0, (now - start) / 220));

/** If animation frames stall, a glide lands at its end after this long. */
export const glideFallbackMs = 450;

/** The map's zoom range (1 = the whole city). */
export const minZoom = 0.5;
export const maxZoom = 1024;
/** One press of + or −, or one arrow key. */
export const zoomStep = 1.4;

export const clampZoom = (zoom: number) =>
  Math.min(maxZoom, Math.max(minZoom, zoom));
/** One step in (+), within the range. */
export const zoomIn = (zoom: number) => clampZoom(zoom * zoomStep);
/** One step out (−), within the range. */
export const zoomOut = (zoom: number) => clampZoom(zoom / zoomStep);
/** A double-tap or double-click doubles the zoom (Shift + double-click halves it). */
export const doubleTapZoom = (zoom: number, out = false) =>
  clampZoom(out ? zoom / 2 : zoom * 2);

/**
 * The zoom after one wheel event: a mouse wheel notch or a trackpad scroll
 * (gentle), or a trackpad pinch, which browsers send with ctrlKey (faster).
 * Lines (deltaMode 1) are about 16 pixels.
 */
export function wheelZoom(
  zoom: number,
  e: { deltaY: number; deltaMode: number; ctrlKey: boolean },
) {
  const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  const rate = e.ctrlKey ? 0.01 : 0.0025;
  return clampZoom(zoom * Math.exp(-delta * rate));
}
