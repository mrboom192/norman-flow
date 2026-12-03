// Shows the Presentation tour start screen (/start) on every app open: the
// first app page of a page load, a return from the browser's back-forward
// cache, or /landing's "Explore in the Norman Flow app" (src/services/launch.ts).
// Rendered by the root layout outside /landing and /qr.
import { router, usePathname, useRootNavigationState } from "expo-router";
import { useEffect, useState } from "react";
import { takeStartScreen, watchReopen } from "../services/launch";
import { useFlow } from "../store/useFlow";

export function StartScreenGate() {
  const hydrated = useFlow((s) => s.hydrated);
  const ready = Boolean(useRootNavigationState()?.key);
  const pathname = usePathname();
  // Bumped when the page comes back from the back-forward cache.
  const [opens, setOpens] = useState(0);
  useEffect(() => watchReopen(() => setOpens((n) => n + 1)), []);
  useEffect(() => {
    if (!hydrated || !ready) return;
    if (takeStartScreen()) router.push("/start");
  }, [hydrated, ready, opens, pathname]);
  return null;
}
