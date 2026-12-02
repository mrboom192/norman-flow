// Timing for the map's glides (the + / − buttons, a ward focus, a road
// zoomed to fit). Pure, so tests don't load the map.

/** 0 to 1 over a 220 ms glide, never outside that range. */
export const glideProgress = (now: number, start: number) =>
  Math.min(1, Math.max(0, (now - start) / 220));
