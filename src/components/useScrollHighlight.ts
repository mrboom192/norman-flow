// Scroll to one item on a page and highlight it for a few seconds: a Glossary
// term, a Sources entry or a Data page number opened from a chatbot link.
import { useEffect, useRef, useState } from "react";
import type { ScrollView, View } from "react-native";

export const highlightMs = 4000;

export function useScrollHighlight(
  scroll: React.RefObject<React.ComponentRef<typeof ScrollView> | null>,
  wanted: string | undefined,
) {
  const views = useRef(new Map<string, React.ComponentRef<typeof View> | null>());
  const [lit, setLit] = useState<string>();
  useEffect(() => {
    if (!wanted) return;
    let tries = 0;
    let find: ReturnType<typeof setTimeout>;
    let clear: ReturnType<typeof setTimeout>;
    const go = () => {
      const view = views.current.get(wanted);
      const content = scroll.current?.getInnerViewRef?.();
      // The page may still be laying out; try for about 2 seconds.
      if (!view || !content) {
        if (tries++ < 20) find = setTimeout(go, 100);
        return;
      }
      view.measureLayout(
        content,
        (_x, y) =>
          scroll.current?.scrollTo({ y: Math.max(0, y - 16), animated: true }),
        () => undefined,
      );
      setLit(wanted);
      clear = setTimeout(() => setLit(undefined), highlightMs);
    };
    find = setTimeout(go, 60);
    return () => {
      clearTimeout(find);
      clearTimeout(clear);
    };
  }, [scroll, wanted]);
  /** Ref callback for an item. */
  const register = (id: string) => (view: React.ComponentRef<typeof View> | null) => {
    views.current.set(id, view);
  };
  return { register, lit };
}

/** The look of a highlighted item: the accent outline on a light tint. */
export const highlightStyle = (c: { primaryTint: string; primaryOutline: string }) => ({
  backgroundColor: c.primaryTint,
  borderWidth: 2,
  borderColor: c.primaryOutline,
});
