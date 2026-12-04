import { createContext, type RefObject, useCallback, useRef } from "react";
import type { LayoutChangeEvent, ScrollView, View } from "react-native";

type TargetView = React.ComponentRef<typeof View>;
type ScrollRef = RefObject<React.ComponentRef<typeof ScrollView> | null>;

// Screens register the views the coach-mark tour highlights. The tour lives in
// the root layout, so it can follow the tour between tabs and other routes.
export type TourTargetId =
  | "home-map"
  | "home-data"
  | "data-source"
  | "ranks-metrics"
  | "ranks-sort"
  | "ranks-export"
  | "ranks-wards"
  | "ranks-first"
  | "chat-input"
  | "chat-history"
  | "menu-data"
  | "menu-appearance"
  | "menu-saved"
  | "map-search"
  | "map-modes"
  | "map-summary"
  | "map-tools"
  | "import-files"
  | "diagnostics-review"
  | "home-stats"
  | "menu-resources"
  | "menu-account"
  | "menu-tiles"
  | "home-wards"
  | "home-for-you"
  | "road-pin"
  | "ranks-pin"
  | "menu-list"
  | "menu-update"
  | "road-now"
  | "road-counts"
  | "road-crashes"
  | "patterns-filters"
  | "watch-over"
  | "glossary-search"
  | "sources-list"
  | "crashes-cleaning"
  | "score-steps"
  | "recommendations-list"
  | "downloads-tools"
  | "road-ranks"
  | "yearly-top"
  | "strengths-list"
  | "timeline-list"
  | "excel-tool"
  | "colab-steps"
  | "score-example"
  | "reasons-list"
  | "menu-help"
  | "install-help"
  | "ranks-pdf"
  | "road-share"
  | "road-compare"
  | "findings-list"
  | "account-page"
  | "home-help"
  | "home-account"
  | "home-glance"
  | "home-more"
  | "ranks-glance"
  | "glance-page"
  | "data-cards"
  | "feedback-form"
  | "road-report"
  | "menu-feedback"
  | "menu-inbox"
  | "inbox-list"
  | "inbox-message"
  | "watch-line-admin"
  | "settings-admin"
  | "road-compare-button"
  | "road-actions"
  | "road-segment"
  | "road-reasons"
  | "map-layers"
  | "map-card"
  | "chat-questions"
  | "update-restore"
  | "tab-chat"
  | "map-did-you-mean"
  | "home-buttons"
  | "layers-panel"
  | "layer-combined"
  | "layer-vc"
  | "layer-collisions"
  | "layer-hotspots"
  | "layer-gaps"
  | "layer-segments"
  | "layer-wards"
  | "filters-panel"
  | "map-zoom"
  | "settings-display"
  | "watch-line-settings"
  | "finalize-data"
  | "demo-inbox-list"
  | "demo-report"
  | "demo-watch-line"
  | "demo-finalize"
  | "demo-update"
  | "demo-import-preview"
  | "demo-cleaning"
  | "demo-restore"
  | "demo-fix-format"
  | "demo-manage"
  | "demo-saved"
  | "demo-tools"
  | "demo-review"
  | "menu-search"
  | "menu-group-list"
  | "fix-format-tool"
  | "update-tools"
  | "import-reports-list"
  | "update-fixformat"
  | "demo-fixformat-row"
  | "demo-import-report"
  | "settings-more"
  | "reports-list"
  | "team-page"
  | "road-changes-list"
  | "road-change-button"
  | "ranks-weighting"
  | "menu-whatif";

type Target = {
  view: TargetView | null;
  /** Fallback offset if the scroll content cannot be measured. */
  y: number;
  scroll?: ScrollRef;
};
// Each id can be registered by more than one mounted view (the desktop
// sidebar is drawn on the tabs and on the map page). Each hook keeps its own
// entry; the newest one still mounted is the one highlighted, so a copy
// unmounting never clears the one still on screen.
const targets = new Map<TourTargetId, Target[]>();
// Told when a view registers or leaves, so a step whose highlight renders
// late (the Menu's Account row once sign-in is known) is found then.
const changeListeners = new Set<(id: TourTargetId) => void>();
const changed = (id: TourTargetId) => changeListeners.forEach((l) => l(id));
/** Calls `listener` with a target's id whenever one of its views mounts or unmounts. */
export function onTourTargetChange(listener: (id: TourTargetId) => void) {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}
const latest = (id: TourTargetId) => {
  const list = targets.get(id);
  return list?.[list.length - 1];
};

export function useTourTarget(id: TourTargetId, scroll?: ScrollRef) {
  const entry = useRef<Target | null>(null);
  const ref = useCallback(
    (view: TargetView | null) => {
      const list = targets.get(id) ?? [];
      if (view) {
        const next: Target = { y: entry.current?.y ?? 0, view, scroll };
        const rest = list.filter((t) => t !== entry.current);
        entry.current = next;
        targets.set(id, [...rest, next]);
      } else {
        targets.set(
          id,
          list.filter((t) => t !== entry.current),
        );
        entry.current = null;
      }
      changed(id);
    },
    [id, scroll],
  );
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    if (entry.current) entry.current.y = e.nativeEvent.layout.y;
  }, []);
  // data-tour-target on the web: lets checks find exactly what a step points at.
  return {
    ref,
    onLayout,
    collapsable: false as const,
    ...({ dataSet: { tourTarget: id } } as object),
  };
}

/**
 * The view a step highlights: the newest one that's on screen (an id can be
 * registered by a visible control and a hidden copy, e.g. in a closed sheet),
 * else the newest.
 */
export function getTourTarget(id: TourTargetId) {
  const list = targets.get(id) ?? [];
  if (typeof HTMLElement !== "undefined")
    for (let i = list.length - 1; i >= 0; i--) {
      const view = list[i].view as unknown;
      if (view instanceof HTMLElement) {
        const r = view.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return list[i];
      }
    }
  return latest(id);
}

/** Scrolls a registered view's screen so the view sits near the top. */
export function scrollToTarget(id: TourTargetId) {
  const target = latest(id);
  const scroll = target?.scroll?.current;
  if (!target || !scroll) return;
  const to = (y: number) =>
    scroll.scrollTo({ y: Math.max(0, y - 16), animated: true });
  const content = scroll.getInnerViewRef?.();
  if (target.view && content)
    target.view.measureLayout(
      content,
      (_x, y) => to(y),
      () => to(target.y),
    );
  else to(target.y);
}

/**
 * The scroll view of the page a tour target is on, so the tour can scroll to
 * it. InfoPage provides it; `TourSpot` (src/components/TourSpot.tsx) reads it.
 */
export const TourScrollContext = createContext<ScrollRef | undefined>(
  undefined,
);
