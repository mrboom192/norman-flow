import { Platform } from "react-native";

/**
 * Top safe-area padding (the iPhone's clock and battery). On the web it's
 * CSS `env(safe-area-inset-top)`, so the browser sizes it directly and the
 * header color reaches the top edge even before (or without) JavaScript
 * measuring the inset; native apps use the measured inset.
 */
export const safeTop = (measured: number) =>
  Platform.OS === "web"
    ? ("env(safe-area-inset-top, 0px)" as unknown as number)
    : measured;
