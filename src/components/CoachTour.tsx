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
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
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
import { Button, Card, Row, T } from "./ui";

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

  if (!tour || !current || !onPage) return null;

  /** Ends the tour; before the last step, remembers it for Resume tour. */
  function finish(completed: boolean) {
    useFlow.getState().set({
      tour: null,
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
    />
  );
}

function TourCallout({
  tour,
  access,
  ctx,
  onEnd,
}: {
  tour: ActiveTour;
  access: TourAccess;
  ctx: TourContext;
  onEnd: (completed: boolean) => void;
}) {
  const { mode, step } = tour;
  const steps = tourStepsFor(mode, access);
  const current = steps[step];
  const [listOpen, setListOpen] = useState(false);
  const c = useTheme();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [bounds, setBounds] = useState<Bounds | null>();
  const [cardHeight, setCardHeight] = useState(250);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;
    const later = (callback: () => void, delay: number) =>
      timers.push(setTimeout(callback, delay));
    const measure = () => {
      if (!current.target) return;
      const view = getTourTarget(current.target)?.view;
      view?.measureInWindow((x, y, width, height) => {
        if (cancelled) return;
        // Not laid out yet: look again shortly, rather than show the card
        // with nothing highlighted.
        if (!width || !height) {
          if (++tries < 50) later(find, 100);
          else setBounds(null);
          return;
        }
        setBounds({
          x,
          y,
          width,
          height,
          radius: targetRadius(view, width, height),
        });
      });
    };
    let tries = 0;
    const find = () => {
      if (!current.target) {
        setBounds(null);
        return;
      }
      const target = getTourTarget(current.target);
      if (!target?.view) {
        // Wait for the page and its highlight to load (up to 5 s); only
        // then show the card without a highlight.
        if (++tries < 50) later(find, 100);
        else setBounds(null);
        return;
      }
      const scroll = target.scroll?.current;
      const scrollTo = (y: number) => {
        if (cancelled) return;
        scroll?.scrollTo({ y: Math.max(0, y - 32), animated: false });
        later(measure, 100);
      };
      const content = scroll?.getInnerViewRef();
      // A target without its screen's scroll view (web): bring it into view
      // directly, so a step never points at something scrolled off screen.
      if (!content && typeof HTMLElement !== "undefined") {
        const el = target.view as unknown;
        if (el instanceof HTMLElement) {
          const box = el.getBoundingClientRect();
          if (box.top < 0 || box.bottom > window.innerHeight)
            el.scrollIntoView({ block: "center", inline: "nearest" });
        }
      }
      if (content) {
        target.view.measureLayout(
          content,
          (_x, y) => scrollTo(y),
          () => scrollTo(target.y),
        );
      } else {
        measure();
      }
    };
    later(find, 260);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [current.target, height, width]);

  if (bounds === undefined) return null;
  const last = step === steps.length - 1;
  const go = (step: number) => useFlow.getState().set({ tour: { mode, step } });
  const shade = "rgba(24,12,20,0.68)";
  const calloutWidth = Math.min(width - 32, 410);
  const topLimit = insets.top + 12;
  const bottomLimit = Math.max(
    topLimit,
    height - insets.bottom - 12 - cardHeight,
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
      hole = { top, bottom, left, right, radius };
      calloutLeft = Math.max(16, Math.min(left, width - calloutWidth - 16));
      if (bottom + 12 <= bottomLimit) calloutTop = bottom + 12;
      else if (top - cardHeight - 12 >= topLimit)
        calloutTop = top - cardHeight - 12;
      else calloutTop = top > height - bottom ? topLimit : bottomLimit;
    }
  }
  return (
    <Modal transparent visible onRequestClose={() => onEnd(false)}>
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
            padding: 16,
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
                accessibilityLabel="All tour steps"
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
                  size={21}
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
                  <T size={14} style={{ lineHeight: 21 }}>
                    {stepText(current.body, ctx)}
                  </T>
                </ScrollView>
              </>
            )}
            <Row style={{ justifyContent: "flex-end" }}>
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
    </Modal>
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
