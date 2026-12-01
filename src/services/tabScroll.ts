// Tap the tab you're already on to scroll that screen back to the top. Each
// tab screen registers its scroll view under its path ("/", "/ranks",
// "/chat", "/menu"); the phone tab bar and the desktop sidebar call
// `scrollTabToTop` when the tapped tab is the current one.
import { type RefObject, useEffect } from "react";

type Scroller = {
  scrollTo: (o: { x?: number; y: number; animated?: boolean }) => void;
  getScrollableNode?: () => unknown;
};

const scrollers = new Map<string, RefObject<Scroller | null>>();

/** Register a tab screen's scroll view. `path` null registers nothing. */
export function useTabScrollTop(
  path: string | null,
  ref: RefObject<unknown>,
) {
  useEffect(() => {
    if (!path) return;
    const entry = ref as RefObject<Scroller | null>;
    scrollers.set(path, entry);
    return () => {
      if (scrollers.get(path) === entry) scrollers.delete(path);
    };
  }, [path, ref]);
}

/**
 * Smoothly scroll the tab's screen to the top. Returns false (and does
 * nothing) when the screen isn't registered or is already at the top.
 */
export function scrollTabToTop(path: string): boolean {
  const view = scrollers.get(path)?.current;
  if (!view) return false;
  // On the web the scroll position is readable: already at the top, nothing
  // to do. Native scroll views ignore a scroll to where they already are.
  const node = view.getScrollableNode?.() as { scrollTop?: number } | null;
  if (node && typeof node.scrollTop === "number" && node.scrollTop <= 0)
    return false;
  view.scrollTo({ x: 0, y: 0, animated: true });
  return true;
}
