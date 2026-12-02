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
import { getTourTarget } from "./tourTargets";
import {
  cardSide,
  clearTourSpacers,
  freeSpace,
  onLateLayout,
  safeBottomPx,
  scrollIntoSpace,
  targetTop,
  topObstruction,
} from "./tourPlacement";
import { Button, Card, Row, T } from "./ui";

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
  // Panels (web <dialog>s) opening or closing: draw the tour again inside
  // the topmost one.
  const [dialogs, setDialogs] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof MutationObserver === "undefined") return;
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
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [bounds, setBounds] = useState<Bounds | null>();
  const [cardHeight, setCardHeight] = useState(250);

  // The top and bottom edges the tour keeps clear: the status bar / notch
  // (plus any fixed bar along the top) and the home indicator. Measured on
  // the web, where the safe-area insets come from CSS env().
  const [edges, setEdges] = useState({ top: insets.top, bottom: insets.bottom });
  const cardHeightRef = useRef(cardHeight);
  useEffect(() => {
    cardHeightRef.current = cardHeight;
  });

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;
    const later = (callback: () => void, delay: number) =>
      timers.push(setTimeout(callback, delay));
    const web = Platform.OS === "web" && typeof document !== "undefined";
    const readEdges = () => {
      const next = web
        ? {
            top: topObstruction(document.querySelector("[data-tour-overlay]")),
            bottom: safeBottomPx(),
          }
        : { top: insets.top, bottom: insets.bottom };
      setEdges((e) =>
        e.top === next.top && e.bottom === next.bottom ? e : next,
      );
      return next;
    };
    /** The free space for the item, with the card at the bottom. */
    const space = () => {
      const e = readEdges();
      return freeSpace(e.top, height - e.bottom - 12 - cardHeightRef.current);
    };
    let tries = 0;
    const measure = () => {
      if (!current.target) return;
      const view = getTourTarget(current.target)?.view;
      view?.measureInWindow((x, y, width, height) => {
        if (cancelled) return;
        // Not laid out yet: look again shortly, rather than show the card
        // with nothing highlighted.
        if (!width || !height) {
          if (++tries < findTries) later(find, 100);
          else setBounds(null);
          return;
        }
        readEdges();
        setBounds({
          x,
          y,
          width,
          height,
          radius: targetRadius(view, width, height),
        });
      });
    };
    /** Measures now and again as the scroll and layout settle. */
    const settle = () => {
      if (typeof requestAnimationFrame !== "undefined")
        requestAnimationFrame(() => {
          if (!cancelled) measure();
        });
      later(measure, 120);
      later(measure, 450);
    };
    const find = () => {
      if (!current.target) {
        setBounds(null);
        return;
      }
      const target = getTourTarget(current.target);
      if (!target?.view) {
        // Wait for the page and its highlight to load (about 2 s); then show
        // the card in the middle without a highlight, never hang.
        if (++tries < findTries) later(find, 100);
        else setBounds(null);
        return;
      }
      // Web: scroll the item's own scroll container so the item sits in the
      // free space between the status bar and the tour card.
      const el = target.view as unknown;
      if (web && typeof HTMLElement !== "undefined" && el instanceof HTMLElement) {
        scrollIntoSpace(el, space());
        settle();
        return;
      }
      // Native: the same placement through the screen's ScrollView.
      const scroll = target.scroll?.current;
      const content = scroll?.getInnerViewRef();
      if (!scroll || !content) {
        measure();
        return;
      }
      const scrollBox = scroll as unknown as {
        measureInWindow?: (cb: (x: number, y: number) => void) => void;
      };
      const view = target.view;
      const place = (contentY: number) =>
        view.measureInWindow((_x, _y, _w, itemHeight) => {
          if (!scrollBox.measureInWindow) return settle();
          scrollBox.measureInWindow((_sx, scrollTop) => {
            if (cancelled) return;
            const want = targetTop(itemHeight, space());
            scroll.scrollTo({
              y: Math.max(0, contentY - (want - scrollTop)),
              animated: false,
            });
            settle();
          });
        });
      view.measureLayout(
        content,
        (_x, y) => place(y),
        () => place(target.y),
      );
    };
    later(find, 260);
    const stopLate = onLateLayout(() => {
      if (!cancelled) measure();
    });
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      stopLate();
    };
    // Placed again on rotate or resize, and once the card's real height is known.
  }, [current.target, height, width, cardHeight, insets.top, insets.bottom]);

  if (bounds === undefined) return null;
  const last = step === steps.length - 1;
  const go = (step: number) => useFlow.getState().set({ tour: { mode, step } });
  const shade = "rgba(24,12,20,0.68)";
  const calloutWidth = Math.min(width - 32, 380);
  const topLimit = edges.top + 12;
  const bottomLimit = Math.max(
    topLimit,
    height - edges.bottom - 12 - cardHeight,
  );
  let calloutTop = (topLimit + bottomLimit) / 2;
  let calloutLeft = (width - calloutWidth) / 2;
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
    const pad = 6;
    const top = Math.max(0, bounds.y - pad);
    const bottom = Math.min(height, bounds.y + bounds.height + pad);
    const left = Math.max(0, bounds.x - pad);
    const right = Math.min(width, bounds.x + bounds.width + pad);
    if (bottom > top && right > left) {
      const radius = Math.min(
        (bounds.radius ?? 12) + pad,
        (bottom - top) / 2,
        (right - left) / 2,
      );
      calloutLeft = (width - calloutWidth) / 2;
      // The card sits at the bottom, below the item (scrolled into the space
      // above it), unless the item is fixed low on the screen.
      const side = cardSide({ top, bottom }, cardHeight, { top: topLimit, bottom: bottomLimit });
      calloutTop = side === "top" ? topLimit : bottomLimit;
      // Never under the status bar or a top bar, never behind the card: a
      // tall highlight is cut at those edges.
      const clipped =
        side === "top"
          ? { top: Math.max(top, calloutTop + cardHeight + 4), bottom }
          : { top: Math.max(top, edges.top + 4), bottom: Math.min(bottom, calloutTop - 4) };
      if (clipped.bottom - clipped.top >= 24)
        hole = {
          ...clipped,
          left,
          right,
          radius: Math.min(radius, (clipped.bottom - clipped.top) / 2),
        };
      else hole = { top, bottom, left, right, radius };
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
        ) : (
          <View style={{ flex: 1, backgroundColor: shade }} />
        )}
        <Card
          style={{
            position: "absolute",
            top: calloutTop,
            left: calloutLeft,
            width: calloutWidth,
            padding: 14,
            gap: 8,
          }}
        >
          <View
            onLayout={({ nativeEvent }) =>
              setCardHeight(nativeEvent.layout.height + 32)
            }
            style={{ gap: 10 }}
          >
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
                  backgroundColor: c.tileTint,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <T
                  size={13}
                  style={{ fontFamily: fonts.bold, color: c.onTileTint }}
                >
                  Step {step + 1} of {steps.length}
                </T>
                {listOpen ? (
                  <ChevronUp size={16} color={c.onTileTint} />
                ) : (
                  <ChevronDown size={16} color={c.onTileTint} />
                )}
              </Pressable>
              <Button
                outline
                label="Finish tour"
                onPress={() => onEnd(last)}
                style={{ minHeight: 44 }}
              />
            </Row>
            <T muted size={12}>
              {tourNames[mode]}
            </T>
            {listOpen ? (
              <ScrollView
                ref={listRef}
                accessibilityLabel="All tour steps"
                // Opens at the current step (highlighted).
                onContentSizeChange={() =>
                  listRef.current?.scrollTo({
                    y: Math.max(0, step * 44 - 88),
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
                  <Pressable
                    key={`${i}-${s.title}`}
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
              <Button outline label="Pause" onPress={onPause} />
              <View style={{ flex: 1 }} />
              {step > 0 && (
                <Button outline label="Back" onPress={() => go(step - 1)} />
              )}
              <Button
                label={last ? "Done" : "Next"}
                onPress={last ? () => onEnd(true) : () => go(step + 1)}
              />
            </Row>
          </View>
        </Card>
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
          <T key={i} size={14} style={{ fontFamily: fonts.bold, lineHeight: 20 }}>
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
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <T size={18} style={{ color: c.onPrimary }}>
            ×
          </T>
        </Pressable>
      </View>
    </View>
  );
}
