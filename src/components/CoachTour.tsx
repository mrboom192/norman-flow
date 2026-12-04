import {
  type Href,
  router,
  useGlobalSearchParams,
  usePathname,
} from "expo-router";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  type ViewStyle,
  useWindowDimensions,
} from "react-native";
import { topLayerPortal } from "./topLayerPortal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { buildTourContext, type TourContext } from "../analysis/tourContext";
import {
  type ActiveTour,
  getTourStep,
  stepText,
  type TourAccess,
  tourNames,
  tourStepsFor,
} from "../config/tours";
import {
  combine,
  useFlow,
  useTourAccess,
  useWatchLine,
} from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import Svg, { Path } from "react-native-svg";
import { getTourTarget, onTourTargetChange } from "./tourTargets";
import { preloadBasemap } from "./GoogleBasemap";
import {
  arrowLeft,
  cardGap,
  cardPlacement,
  clearTourSpacers,
  freeSpace,
  placementProblems,
  replaceCard,
  ring,
  screenEdges,
  scrollIntoSpace,
  targetTop,
  watchTarget,
  whenSettled,
} from "./tourPlacement";
import { Button, Card, Row, T } from "./ui";

/** Development builds: a step whose card still can't fit is logged once. */
const warned = new Set<string>();
function warnPlacement(target: string, problems: string[]) {
  if (!__DEV__ || warned.has(target)) return;
  warned.add(target);
  console.warn(`Tour step "${target}": ${problems.join(", ")}.`);
}

/** About 2 s of looking for a highlight before showing the step without one. */
const findTries = 20;

type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** The item's corner radius, for a matching spotlight. */
  radius?: number;
};

/** A highlighted item's view. */
type TourView = NonNullable<
  NonNullable<ReturnType<typeof getTourTarget>>["view"]
>;

/** The dim over the map during map steps: the map stays clearly visible. */
export const mapShade = "rgba(24,12,20,0.28)";

export function CoachTour() {
  const tour = useFlow((s) => s.tour);
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const pathname = usePathname();
  const search = useGlobalSearchParams();
  const access = useTourAccess();
  const current = getTourStep(tour, access);
  // Numbers and road pages the steps mention, from the loaded data.
  const watchLine = useWatchLine();
  const ctx = useMemo(
    () => buildTourContext(combine(files), results, watchLine),
    [files, results, watchLine],
  );
  const params = current?.params?.(ctx);

  // The step's page is open with its parameters (a road page for the right
  // road), so the card never shows over the wrong page.
  const onPage =
    !!current &&
    pathname === current.route &&
    Object.entries(params ?? {}).every(([k, v]) => search[k] === v);
  // Starting or resuming a tour drops a paused one.
  useEffect(() => {
    if (tour && useFlow.getState().tourPaused)
      useFlow.getState().set({ tourPaused: null });
  }, [tour]);
  // The room added at the bottom of pages for the tour goes away when the
  // tour ends or pauses.
  useEffect(() => {
    if (!tour) clearTourSpacers();
  }, [tour]);
  useEffect(() => () => clearTourSpacers(), []);
  // The state a step needs (a road selected on the map, Ward 7 on
  // Rankings), set once when the step starts, before its page opens.
  const setupFor = useRef<string | null>(null);
  const stepKey = tour && current ? `${tour.mode}:${tour.step}` : null;
  useEffect(() => {
    // A tour that ended and starts again runs each step's setup again.
    if (!stepKey) setupFor.current = null;
    if (!stepKey || !current?.setup || setupFor.current === stepKey) return;
    setupFor.current = stepKey;
    useFlow.getState().set(current.setup(ctx));
  }, [stepKey, current, ctx]);
  useEffect(() => {
    // Go to the step's page first; the card shows once it's there and its
    // highlight has loaded. Let Welcome finish dismissing first.
    if (current && pathname !== "/welcome" && !onPage)
      router.navigate(
        params ? ({ pathname: current.route, params } as Href) : current.route,
      );
  }, [current, pathname, params, onPage]);

  // One step before the full map (the Home map card in the presentation
  // tour), the map screen is built in the background and Google's map script
  // starts loading, so the next step shows a drawn map right away.
  const next = tour ? tourStepsFor(tour.mode, access)[tour.step + 1] : undefined;
  const preloadMap =
    !!current && current.route !== "/search" && next?.route === "/search";
  useEffect(() => {
    if (!preloadMap) return;
    if (Platform.OS === "web") preloadBasemap();
    // Only a head start: if preloading isn't possible, the map opens as usual.
    try {
      router.prefetch?.("/search");
    } catch {}
  }, [preloadMap]);

  // If the page never opens (a route that doesn't load, a panel in the
  // way), show the card anyway after 2 s, so a tour never hangs.
  const [lateFor, setLateFor] = useState<string | null>(null);
  useEffect(() => {
    if (!stepKey || onPage) return;
    const timer = setTimeout(() => setLateFor(stepKey), 2000);
    return () => clearTimeout(timer);
  }, [stepKey, onPage]);
  if (!tour || !current || (!onPage && lateFor !== stepKey)) return null;

  /** Ends the tour; before the last step, remembers it for Resume tour. */
  function finish(completed: boolean) {
    useFlow.getState().set({
      tour: null,
      tourPaused: null,
      tourResume: completed || !tour ? null : tour,
    });
    if (pathname !== "/") router.navigate("/");
  }

  return (
    <TourCallout
      key={`${tour.mode}:${tour.step}`}
      tour={tour}
      access={access}
      ctx={ctx}
      onEnd={finish}
      onPause={() =>
        // Hide the tour; the Resume pill brings back the same step and page.
        useFlow.getState().set({ tour: null, tourPaused: tour })
      }
    />
  );
}

function TourCallout({
  tour,
  access,
  ctx,
  onEnd,
  onPause,
}: {
  tour: ActiveTour;
  access: TourAccess;
  ctx: TourContext;
  onEnd: (completed: boolean) => void;
  onPause: () => void;
}) {
  const { mode, step } = tour;
  const steps = tourStepsFor(mode, access);
  const current = steps[step];
  const [listOpen, setListOpen] = useState(false);
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // Where each step's row sits in the open list, so it opens at this step.
  const rowY = useRef<Record<number, number>>({});
  // Panels (web <dialog>s) opening or closing: draw the tour again inside
  // the topmost one.
  const [dialogs, setDialogs] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof MutationObserver === "undefined")
      return;
    const count = () => document.querySelectorAll("dialog[open]").length;
    let last = count();
    const observer = new MutationObserver(() => {
      const now = count();
      if (now !== last) {
        last = now;
        setDialogs(now);
      }
    });
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => observer.disconnect();
  }, []);
  const c = useTheme();
  // Back and Pause: white (the card) with a thin border that shows on it.
  const secondary = { backgroundColor: c.surface, borderColor: c.muted };
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [bounds, setBounds] = useState<Bounds | null>();
  const [cardHeight, setCardHeight] = useState(0);

  // The edges the tour keeps clear: below the status bar / notch and the
  // status strip, above the phone tab bar and the home indicator. Measured
  // on the web (CSS env()); the safe-area insets on native.
  const [edges, setEdges] = useState({
    top: insets.top,
    bottom: height - insets.bottom,
  });
  // The card is laid out (invisibly) before anything is placed, so the
  // placement uses its real height and nothing jumps afterwards.
  // If the card's size never arrives, place with an estimate rather than wait.
  useEffect(() => {
    const t = setTimeout(() => setCardHeight((h) => h || 240), 300);
    return () => clearTimeout(t);
  }, []);
  const cardHeightRef = useRef(cardHeight);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    cardHeightRef.current = cardHeight;
  });

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cleanups: (() => void)[] = [];
    let cancelled = false;
    const later = (callback: () => void, delay: number) =>
      timers.push(setTimeout(callback, delay));
    const web = Platform.OS === "web" && typeof document !== "undefined";
    const readEdges = () => {
      const next = web
        ? screenEdges(height)
        : { top: insets.top, bottom: height - insets.bottom };
      setEdges((e) =>
        Math.abs(e.top - next.top) < 0.5 &&
        Math.abs(e.bottom - next.bottom) < 0.5
          ? e
          : next,
      );
      return next;
    };
    const show = (x: number, y: number, w: number, h: number, view: TourView) =>
      setBounds((b) =>
        b &&
        Math.abs(b.x - x) < 0.5 &&
        Math.abs(b.y - y) < 0.5 &&
        Math.abs(b.width - w) < 0.5 &&
        Math.abs(b.height - h) < 0.5
          ? b
          : { x, y, width: w, height: h, radius: targetRadius(view, w, h) },
      );
    let tries = 0;
    // The view being placed: when another view registers for this step's
    // target later (the page finished loading, or the Menu swapped its
    // Account row in), start over with it.
    let placedView: unknown = null;
    const retry = () => {
      if (++tries < findTries) later(find, 100);
      else setBounds(null);
    };
    const find = () => {
      if (cancelled) return;
      if (!current.target) {
        readEdges();
        setBounds(null);
        return;
      }
      const target = getTourTarget(current.target);
      const view = target?.view;
      // Wait for the page and its highlight to load (about 2 s); then show
      // the card in the middle without a highlight, never hang.
      if (!target || !view) return retry();
      placedView = view;
      const el = view as unknown;
      if (
        web &&
        typeof HTMLElement !== "undefined" &&
        el instanceof HTMLElement
      ) {
        // Only once the page has finished opening (its slide-in, the map's
        // first layout): place the item, then measure once it has settled,
        // and again whenever anything scrolls or the item changes size.
        cleanups.push(
          whenSettled(el, (first) => {
            if (cancelled) return;
            if (!first.width || !first.height) return retry();
            const e = readEdges();
            const scrolled = scrollIntoSpace(
              el,
              cardHeightRef.current || 240,
              freeSpace(e.top, e.bottom),
            );
            const place = () => {
              if (cancelled) return;
              const measure = () => {
                // The card's real height too (layout events can lag).
                const box = cardRef.current as unknown as HTMLElement | null;
                const ch = box?.getBoundingClientRect?.().height;
                if (ch && Math.abs(ch - cardHeightRef.current) > 2) {
                  // The card grew or shrank (large text, a longer step):
                  // place the item again for its real height.
                  cardHeightRef.current = Math.round(ch);
                  setCardHeight(Math.round(ch));
                  const e = readEdges();
                  scrollIntoSpace(
                    el,
                    cardHeightRef.current,
                    freeSpace(e.top, e.bottom),
                  );
                }
                const r = el.getBoundingClientRect();
                if (!r.width || !r.height) return;
                const e = readEdges();
                // A page's entrance animation can still shift the content
                // after the scroll: shortly after placing, put an item
                // that drifted under the top edge back in the free space.
                // (Later, the user may be scrolling to look around.)
                const space = freeSpace(e.top, e.bottom);
                if (
                  Date.now() - placedAt < 1500 &&
                  r.top < space.top + ring - 2 &&
                  // Only when it could scroll: a fixed bar (the map's
                  // search bar) shows right away instead of waiting 1.5s.
                  scrollIntoSpace(el, cardHeightRef.current, space)
                )
                  return;
                show(r.left, r.top, r.width, r.height, view);
              };
              const placedAt = Date.now();
              measure();
              cleanups.push(watchTarget(el, measure));
            };
            // Nothing scrolled (a fixed bar, an item already in place):
            // place it now; otherwise once the scroll has settled.
            if (scrolled) cleanups.push(whenSettled(el, place));
            else place();
          }),
        );
        return;
      }
      // Native: the same placement through the screen's ScrollView.
      const measure = () =>
        view.measureInWindow((x, y, w, h) => {
          if (cancelled) return;
          if (!w || !h) return retry();
          readEdges();
          show(x, y, w, h, view);
        });
      const scroll = target.scroll?.current;
      const content = scroll?.getInnerViewRef();
      const scrollBox = scroll as unknown as {
        measureInWindow?: (cb: (x: number, y: number) => void) => void;
      };
      if (!scroll || !content || !scrollBox.measureInWindow) {
        later(measure, 300);
        return;
      }
      const place = (contentY: number) =>
        view.measureInWindow((_x, _y, _w, itemHeight) =>
          scrollBox.measureInWindow!((_sx, scrollTop) => {
            if (cancelled) return;
            const e = readEdges();
            const want = targetTop(
              itemHeight,
              cardHeightRef.current || 240,
              freeSpace(e.top, e.bottom),
            );
            scroll.scrollTo({
              y: Math.max(0, contentY - (want - scrollTop)),
              animated: false,
            });
            later(measure, 60);
            later(measure, 300);
          }),
        );
      view.measureLayout(
        content,
        (_x, y) => place(y),
        () => place(target.y),
      );
    };
    // The card lays itself out (invisibly) first, so its height is known.
    later(find, 50);
    // A highlight that renders (or is replaced) after the step opened:
    // measure again with the new view.
    const stopListening = onTourTargetChange((id) => {
      if (cancelled || id !== current.target) return;
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          const view = getTourTarget(id)?.view ?? null;
          if (view === placedView) return;
          cleanups.splice(0).forEach((stop) => stop());
          timers.splice(0).forEach(clearTimeout);
          placedView = null;
          tries = 0;
          if (view) find();
          else retry();
        }, 0),
      );
    });
    return () => {
      cancelled = true;
      stopListening();
      timers.forEach(clearTimeout);
      cleanups.forEach((stop) => stop());
    };
    // Placed again on rotate or resize.
  }, [current.target, height, width, insets.top, insets.bottom]);

  const last = step === steps.length - 1;
  const go = (step: number) => useFlow.getState().set({ tour: { mode, step } });
  // A light dim over the map, so the audience still sees all of Norman
  // behind the card; elsewhere the usual darker dim.
  const shade =
    current.route === "/search" ? mapShade : "rgba(24,12,20,0.68)";
  const calloutWidth = Math.min(width - 32, 380);
  const space = freeSpace(edges.top, edges.bottom);
  // Until the highlight is placed: the card laid out out of sight (to measure it).
  const placed = bounds !== undefined;
  let calloutTop = placed
    ? Math.max(
        space.top,
        space.top + (space.bottom - space.top - cardHeight) / 2,
      )
    : -10000;
  const calloutLeft = (width - calloutWidth) / 2;
  let arrow: { side: "above" | "below"; left: number } | null = null;
  let hole: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    radius: number;
  } | null = null;

  if (bounds) {
    // Even padding around the item; the cutout's corners follow the item's
    // own radius (pill buttons, round buttons, 20px cards), plus the padding.
    const pad = ring - 3;
    const top = Math.max(0, bounds.y - pad);
    const bottom = Math.min(height, bounds.y + bounds.height + pad);
    // Kept 3px inside the screen, so the outline of a full-width item shows.
    const left = Math.max(3, bounds.x - pad);
    const right = Math.min(width - 3, bounds.x + bounds.width + pad);
    if (bottom > top && right > left) {
      const radius = Math.min(
        (bounds.radius ?? 12) + pad,
        (bottom - top) / 2,
        (right - left) / 2,
      );
      // The card right next to the item: above it when there's room,
      // otherwise below, with its arrow pointing at the item.
      const item = { top: bounds.y, bottom: bounds.y + bounds.height };
      const holeFor = (place: { side: "above" | "below"; top: number }) => {
        // Never under the status bar, never behind the card: a tall
        // highlight is cut at those edges (its top part shows).
        const clipped =
          place.side === "above"
            ? {
                top: Math.max(
                  top,
                  edges.top + 4,
                  place.top + cardHeight + cardGap + 3,
                ),
                bottom,
              }
            : {
                top: Math.max(top, edges.top + 4),
                bottom: Math.min(bottom, place.top - cardGap - 3),
              };
        return clipped.bottom - clipped.top >= 24
          ? {
              ...clipped,
              left,
              right,
              radius: Math.min(radius, (clipped.bottom - clipped.top) / 2),
            }
          : { top, bottom, left, right, radius };
      };
      let place = cardPlacement(item, cardHeight, space);
      hole = holeFor(place);
      // The check after every placement: the card below the status bar and
      // off its target (the outline included). If it fails, re-place it.
      const cardBox = (t: number) => ({
        top: t,
        bottom: t + cardHeight,
        left: calloutLeft,
        right: calloutLeft + calloutWidth,
      });
      // The whole item with its outline (not the cut highlight), kept to
      // the part on screen.
      const outlined = {
        top: Math.max(top - 3, edges.top),
        bottom: Math.min(bottom + 3, height),
        left: left - 3,
        right: right + 3,
      };
      let problems = cardHeight
        ? placementProblems(cardBox(place.top), outlined, edges.top)
        : [];
      if (problems.length) {
        const again = replaceCard(
          { ...item, left, right },
          cardHeight,
          space,
          cardBox(place.top),
        );
        if (again) {
          place = again;
          hole = holeFor(place);
          problems = placementProblems(cardBox(place.top), outlined, edges.top);
        }
        // Still can't fit (an item too tall for the screen with its card):
        // its top part shows, the highlight cut above the card.
        if (problems.length) warnPlacement(current.target ?? "", problems);
      }
      calloutTop = place.top;
      arrow = {
        side: place.side,
        left: arrowLeft(
          bounds.x,
          bounds.x + bounds.width,
          calloutLeft,
          calloutWidth,
        ),
      };
    }
  }
  const overlay = (
    <View style={{ flex: 1 }}>
      {hole ? (
        <>
          {/* The shade with a rounded cutout (even-odd fill). */}
          <Svg
            width={width}
            height={height}
            style={{ position: "absolute", top: 0, left: 0 }}
            pointerEvents="none"
          >
            <Path
              fillRule="evenodd"
              fill={shade}
              d={`M0 0H${width}V${height}H0Z ${roundedRect(
                hole.left,
                hole.top,
                hole.right - hole.left,
                hole.bottom - hole.top,
                hole.radius,
              )}`}
            />
          </Svg>
          {/* The outline, just outside the cutout, with matching corners. */}
          <View
            pointerEvents="none"
            testID="tour-highlight"
            style={{
              position: "absolute",
              top: hole.top - 3,
              left: hole.left - 3,
              width: hole.right - hole.left + 6,
              height: hole.bottom - hole.top + 6,
              borderWidth: 3,
              borderColor: c.primaryOutline,
              borderRadius: hole.radius + 3,
            }}
          />
        </>
      ) : placed ? (
        <View style={{ flex: 1, backgroundColor: shade }} />
      ) : null}
      <View
        ref={cardRef}
        testID="tour-card"
        onLayout={({ nativeEvent }) => {
          const h = Math.round(nativeEvent.layout.height);
          if (h && Math.abs(h - cardHeight) > 0.5) setCardHeight(h);
        }}
        style={{
          position: "absolute",
          top: calloutTop,
          left: calloutLeft,
          width: calloutWidth,
          opacity: placed ? 1 : 0,
        }}
        pointerEvents={placed ? "auto" : "none"}
        // Hidden from screen readers too until it's placed.
        accessibilityElementsHidden={!placed}
        importantForAccessibility={placed ? "auto" : "no-hide-descendants"}
      >
        <Card style={{ padding: 14, gap: 8 }}>
          <View style={{ gap: 10 }}>
            <Row style={{ alignItems: "center" }}>
              {/* The counter opens a list of every step to jump to. */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${tourNames[mode]}, step ${step + 1} of ${steps.length}. ${listOpen ? "Hide" : "Show"} all steps`}
                accessibilityState={{ expanded: listOpen }}
                onPress={() => setListOpen(!listOpen)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 12,
                  borderRadius: 999,
                  // Dark app color with white text (the light accent with
                  // dark text in dark mode): easy to read, like Next.
                  backgroundColor: c.solidButton,
                  opacity: pressed ? 0.8 : 1,
                })}
                testID="tour-step-pill"
              >
                <T
                  size={13}
                  style={{ fontFamily: fonts.bold, color: c.onSolidButton }}
                >
                  Step {step + 1} of {steps.length}
                </T>
                {listOpen ? (
                  <ChevronUp size={16} color={c.onSolidButton} />
                ) : (
                  <ChevronDown size={16} color={c.onSolidButton} />
                )}
              </Pressable>
              {/* The least prominent: plain text. */}
              <Button
                outline
                label="Finish tour"
                onPress={() => onEnd(last)}
                style={{ minHeight: 44, borderWidth: 0, backgroundColor: "transparent" }}
              />
            </Row>
            <T muted size={12}>
              {current.section
                ? `${tourNames[mode]} · ${current.section}`
                : tourNames[mode]}
            </T>
            {listOpen ? (
              <ScrollView
                ref={listRef}
                accessibilityLabel="All tour steps"
                // Opens at the current step (highlighted).
                onContentSizeChange={() =>
                  listRef.current?.scrollTo({
                    y: Math.max(0, (rowY.current[step] ?? step * 44) - 88),
                    animated: false,
                  })
                }
                style={{
                  maxHeight: Math.max(
                    160,
                    height - insets.top - insets.bottom - 220,
                  ),
                }}
              >
                {steps.map((s, i) => (
                  <View
                    key={`${i}-${s.title}`}
                    onLayout={(e) => {
                      rowY.current[i] = e.nativeEvent.layout.y;
                    }}
                  >
                  {/* The detailed tour's sections: tap one to jump to its first step. */}
                  {s.section && s.section !== steps[i - 1]?.section && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Jump to section: ${s.section}`}
                      testID={`tour-section-${s.section}`}
                      onPress={() => {
                        setListOpen(false);
                        go(i);
                      }}
                      style={({ pressed }) => ({
                        minHeight: 44,
                        justifyContent: "flex-end",
                        paddingHorizontal: 8,
                        paddingTop: i ? 10 : 2,
                        paddingBottom: 4,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <T size={12} style={{ fontFamily: fonts.bold, color: c.ink }}>
                        {s.section}
                      </T>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: i === step }}
                    accessibilityLabel={`Go to step ${i + 1}: ${s.title}`}
                    onPress={() => {
                      setListOpen(false);
                      go(i);
                    }}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingHorizontal: 8,
                      borderRadius: 12,
                      backgroundColor:
                        i === step ? c.primaryTint : "transparent",
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <T
                      muted
                      size={12}
                      style={{ width: 22, textAlign: "right" }}
                    >
                      {i + 1}
                    </T>
                    <T
                      size={14}
                      style={{
                        flex: 1,
                        fontFamily: i === step ? fonts.bold : fonts.body,
                      }}
                    >
                      {s.title}
                    </T>
                  </Pressable>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <>
                <T
                  heading
                  size={18}
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                >
                  {current.title}
                </T>
                <ScrollView
                  style={{
                    maxHeight: Math.max(
                      60,
                      height - insets.top - insets.bottom - 220,
                    ),
                  }}
                >
                  <RichText text={stepText(current.body, ctx)} />
                </ScrollView>
              </>
            )}
            <Row style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
              {/* Pause hides the tour; the Resume pill brings it back. */}
              {/* Pause and Back: white with a thin border (secondary). */}
              <Button outline label="Pause" onPress={onPause} style={secondary} />
              <View style={{ flex: 1 }} />
              {step > 0 && (
                <Button
                  outline
                  label="Back"
                  onPress={() => go(step - 1)}
                  style={secondary}
                />
              )}
              {/* Next / Done: the main button, solid with white bold text. */}
              <Button
                solid
                label={last ? "Done" : "Next"}
                onPress={last ? () => onEnd(true) : () => go(step + 1)}
              />
            </Row>
          </View>
        </Card>
        {arrow && (
          // A small pointer on the card's edge, toward the highlighted item.
          <View
            testID={`tour-arrow-${arrow.side === "above" ? "down" : "up"}`}
            pointerEvents="none"
            style={{
              position: "absolute",
              left: arrow.left - 8,
              width: 16,
              height: 16,
              backgroundColor: c.surface,
              transform: [{ rotate: "45deg" }],
              ...(arrow.side === "above" ? { bottom: -7 } : { top: -7 }),
            }}
          />
        )}
      </View>
    </View>
  );
  // On the web, sheets and panels are <dialog>s in the browser's top layer:
  // draw the tour inside the topmost one so it's never hidden behind a panel.
  if (Platform.OS === "web")
    return topLayerPortal(
      <View
        key={dialogs}
        {...({ dataSet: { tourOverlay: "1" } } as object)}
        style={
          { position: "fixed", inset: 0, zIndex: 10001 } as unknown as ViewStyle
        }
      >
        {overlay}
      </View>,
    );
  return (
    <Modal transparent visible onRequestClose={() => onEnd(false)}>
      {overlay}
    </Modal>
  );
}

/** Tour text with **bold** app part names. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <T size={14} style={{ lineHeight: 20 }}>
      {parts.map((part, i) =>
        i % 2 ? (
          <T
            key={i}
            size={14}
            style={{ fontFamily: fonts.bold, lineHeight: 20 }}
          >
            {part}
          </T>
        ) : (
          part
        ),
      )}
    </T>
  );
}

/** An SVG path for a rounded rectangle. */
function roundedRect(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

/**
 * The highlighted item's corner radius. On the web, the largest radius of the
 * target or a descendant that fills it (the wrapper is often plain while the
 * card or button inside is rounded); a radius of half the height or more is
 * a pill or circle. Phones: 12.
 */
function targetRadius(view: unknown, width: number, height: number) {
  if (
    typeof HTMLElement === "undefined" ||
    typeof getComputedStyle === "undefined" ||
    !(view instanceof HTMLElement)
  )
    return 12;
  let best = 0;
  const queue: [HTMLElement, number][] = [[view, 0]];
  while (queue.length) {
    const [el, depth] = queue.shift()!;
    const r = el.getBoundingClientRect();
    if (Math.abs(r.width - width) <= 6 && Math.abs(r.height - height) <= 6) {
      const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      best = Math.max(best, radius);
    }
    if (depth < 4)
      for (const child of Array.from(el.children))
        if (child instanceof HTMLElement) queue.push([child, depth + 1]);
  }
  return Math.min(best, Math.min(width, height) / 2);
}

/**
 * A paused tour: a small floating pill, "Resume tour (step 12)", that brings
 * back the same step on the same screen. × drops it (Menu → Help → Resume
 * tour still has it).
 */
export function TourResumePill() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const paused = useFlow((s) => s.tourPaused);
  if (!paused) return null;
  const resume = () =>
    useFlow.getState().set({ tour: paused, tourPaused: null });
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        // Above the phone tab bar (and the home indicator).
        bottom: insets.bottom + 84,
        alignItems: "center",
        zIndex: 50,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderRadius: 999,
          backgroundColor: c.primary,
          boxShadow: c.floatShadow,
          borderWidth: 2,
          borderColor: c.primaryOutline,
        }}
      >
        <Pressable
          testID="tour-resume-pill"
          accessibilityRole="button"
          accessibilityLabel={`Resume tour, step ${paused.step + 1}`}
          onPress={resume}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingLeft: 18,
            paddingRight: 8,
            justifyContent: "center",
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <T size={14} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
            {`Resume tour (step ${paused.step + 1})`}
          </T>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close the paused tour"
          onPress={() =>
            useFlow.getState().set({ tourPaused: null, tourResume: paused })
          }
          hitSlop={6}
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T size={18} style={{ color: c.onPrimary }}>
            ×
          </T>
        </Pressable>
      </View>
    </View>
  );
}
