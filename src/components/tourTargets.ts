import { createContext, type RefObject, useCallback } from "react";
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
  | "road-compare-button";

type Target = {
  view: TargetView | null;
  /** Fallback offset if the scroll content cannot be measured. */
  y: number;
  scroll?: ScrollRef;
};
const targets = new Map<TourTargetId, Target>();

export function useTourTarget(id: TourTargetId, scroll?: ScrollRef) {
  const ref = useCallback(
    (view: TargetView | null) => {
      targets.set(id, { y: 0, ...targets.get(id), view, scroll });
    },
    [id, scroll],
  );
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      targets.set(id, {
        view: null,
        ...targets.get(id),
        y: e.nativeEvent.layout.y,
      });
    },
    [id],
  );
  return { ref, onLayout, collapsable: false as const };
}

export function getTourTarget(id: TourTargetId) {
  return targets.get(id);
}

/** Scrolls a registered view's screen so the view sits near the top. */
export function scrollToTarget(id: TourTargetId) {
  const target = targets.get(id);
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
