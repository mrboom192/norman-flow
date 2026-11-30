// Wing-flap timing for FlappingPegasus, in its own file so the root layout
// and tests can read it without loading Reanimated.
/** One wing stroke (down to up, or up to down). */
export const FLAP_MS = 520;
/** One full wing flap: up and back down. The loading screen shows at least this long. */
export const fullFlapMs = FLAP_MS * 2;
