import { useShallow } from "zustand/react/shallow";
import { CrashPointDots, MapViewport } from "./CrashPointDots";
import {
  type ComponentProps,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useState,
  useMemo,
  useContext,
} from "react";
import { CrashDensity } from "./CrashDensity";
import { placeOverLabels } from "../analysis/mapLabels";
import {
  defaultLayerStyle,
  type MapLayer,
  wardLabelScale as wardLabelZoomScale,
  wardStyle,
} from "../analysis/mapLayers";
import type { RankKind } from "../analysis/types";
import { fromMercator, mercator } from "../analysis/mapProjection";
import {
  GoogleBasemap,
  googleMapsWebKey,
  type BasemapStatus,
} from "./GoogleBasemap";
import { segmentGap } from "../analysis/dataGaps";
import { wardBounds } from "../analysis/mapViews";
import { View } from "react-native";
import Svg, {
  Path,
  Polyline,
  Polygon,
  Defs,
  Pattern,
  Rect,
  Circle,
  G,
  Text as SvgText,
} from "react-native-svg";
import { fonts, segmentLengthColor, useTheme } from "../theme";
import { resolveFontFamily, useVision } from "../theme/vision";
import { useFlow } from "../store/useFlow";
import {
  type BasemapView,
  useRoadMapData,
  type MapProps,
} from "./useRoadMapData";
import { MapLoadError } from "./MapLoadError";
import {
  clampZoom,
  doubleTapZoom,
  glideFallbackMs,
  glideProgress,
  wheelZoom,
  zoomIn,
  zoomOut,
} from "./mapGlide";
import { T } from "./ui";
// The web renderer supports DOM click handlers; its shared native types omit them.
// react-native-svg's web build always sets a shape's click handler from
// onPress (dropping onClick), and onPress also adds touch-responder props that
// React warns about. Map shapes pass onClick with onPress={null}: a plain click.
type WebClick = { onClick?: () => void; onPress?: null };
const WebRect = Rect as ComponentType<
  Omit<ComponentProps<typeof Rect>, "onPress"> & WebClick
>;
const WebCircle = Circle as ComponentType<
  Omit<ComponentProps<typeof Circle>, "onPress"> & WebClick
>;
const WebPolyline = Polyline as ComponentType<
  Omit<ComponentProps<typeof Polyline>, "onPress"> & WebClick
>;
const WebPolygon = Polygon as ComponentType<
  Omit<ComponentProps<typeof Polygon>, "onPress"> & WebClick
>;
// Keep pointer updates local: dragging changes the SVG viewport without rebuilding road paths.
function MapSurface({
  children,
  preview,
  zoom,
  focus,
  projection,
  basemap,
  onBasemapStatus,
  onZoomTo,
  resetKey,
  retryKey = 0,
  ready = true,
  homeOffset = 0,
}: {
  /**
   * Moves the map's middle down by this fraction of its height: the map area
   * reaches below the screen by twice that (the presentation tour, so all of
   * Norman shows below the tour card). Nothing is blank at the top.
   */
  homeOffset?: number;
  /** The first view has been worked out; until then the map stays hidden. */
  ready?: boolean;
  /** A new value remounts the basemap (Retry after it couldn't load). */
  retryKey?: number;
  children: ReactNode;
  preview: boolean;
  zoom: number;
  focus?: Focus;
  projection: { x: number; y: number; scale: number };
  basemap: BasemapView;
  onBasemapStatus: (status: BasemapStatus) => void;
  onZoomTo?: (zoom: number) => void;
  resetKey: number;
}) {
  const [center, setCenter] = useState({ x: 0, y: 0 });
  const surface = useRef<HTMLDivElement>(null);
  // Smooth zoom: while a pinch, wheel, double-tap or button zoom is moving,
  // only the SVG viewBox (and the Google camera) follow `liveZoom`; the road
  // and ward layers stay drawn at the committed `zoom` and are redrawn once,
  // when the zoom settles. A zoom change from outside (the + / − buttons, a
  // road zoomed to fit) animates from the old zoom to the new one.
  const [liveZoom, setLiveZoom] = useState<number | null>(null);
  const shownZoom = liveZoom ?? zoom;
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animation = useRef<number | null>(null);
  const glideFrame = useRef<number | null>(null);
  const [committing, setCommitting] = useState<number | null>(null);
  const [lastZoom, setLastZoom] = useState(zoom);
  // A move set from code (the + / − buttons, a ward focus, a road zoomed to
  // fit, Reset): one glide from what's showing to the new view. The first
  // view and Reduce motion jump straight there (`instant`).
  const [glide, setGlide] = useState<Glide | null>(null);
  const [size, setSize] = useState({ width: 360, height: 360 });
  const [measured, setMeasured] = useState(false);
  const [lastFocus, setLastFocus] = useState(focus);
  const [lastReset, setLastReset] = useState(resetKey);
  const [lastMeasured, setLastMeasured] = useState(measured);
  {
    let target = center;
    let moved = false;
    let instant = false;
    if (resetKey !== lastReset) {
      setLastReset(resetKey);
      target = { x: 0, y: 0 };
      moved = true;
    }
    // The first view, worked out before the map had its real size (built
    // while hidden): placed again once it's measured.
    const remeasured = measured !== lastMeasured;
    if (remeasured) setLastMeasured(measured);
    if (focus !== lastFocus || (remeasured && measured && focus?.instant)) {
      setLastFocus(focus);
      // Place the focused road in the upper part of the map, above the details sheet.
      if (focus) {
        target = {
          x: focus.x,
          y:
            focus.y +
            (size.height * (focus.shift ?? 0.22) * 360) /
              Math.max(1, Math.min(size.width, size.height)) /
              zoom,
        };
        moved = true;
        instant = Boolean(focus.instant);
      }
    }
    const zoomChanged = zoom !== lastZoom;
    if (zoomChanged) setLastZoom(zoom);
    // Our own commit (a wheel, pinch or drag that settled): nothing to move.
    const own = zoomChanged && committing === zoom;
    if (own) setCommitting(null);
    if ((zoomChanged && !own) || moved) {
      const from = liveZoom ?? lastZoom;
      if (instant || reducedMotion()) {
        setCenter(target);
        setLiveZoom(null);
        setGlide(null);
      } else {
        // Keep showing the current view this frame: the glide starts here,
        // so the map never jumps to the new zoom and back.
        setLiveZoom(from);
        setGlide({
          fromZoom: from,
          toZoom: zoom,
          fromCenter: center,
          toCenter: target,
        });
      }
    }
  }
  useIsoLayoutEffect(() => {
    const element = surface.current;
    if (!element) return;
    // Measure before the first paint, so the first view is already right.
    const box = element.getBoundingClientRect();
    if (box.width && box.height) {
      setSize({ width: box.width, height: box.height });
      setMeasured(true);
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // A hidden screen measures 0 × 0: keep the last real size.
      if (width && height) {
        setSize({ width, height });
        setMeasured(true);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // A map built while hidden (preloaded a step ahead by the tour, or behind
  // another screen) measures 0 × 0, and its resize observer doesn't always
  // report when it's shown: keep checking until it has a real size.
  useEffect(() => {
    if (measured) return;
    const timer = setInterval(() => {
      const box = surface.current?.getBoundingClientRect();
      if (box?.width && box.height) {
        setSize({ width: box.width, height: box.height });
        setMeasured(true);
      }
    }, 50);
    return () => clearInterval(timer);
  }, [measured]);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const dragged = useRef(false);
  // Touch gestures: every active pointer, the current two-finger pinch and the last tap.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; x: number; y: number } | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  // Latest zoom and center, updated synchronously so several gesture events
  // between renders build on each other instead of on stale props.
  const live = useRef({ zoom, center, onZoomTo });
  // Synced right after each commit, before the next event can run. (A
  // passive effect ran later, after newer wheel events, and put an older zoom
  // back: the map jumped in, bounced back, then settled.)
  useIsoLayoutEffect(() => {
    live.current = { zoom: shownZoom, center, onZoomTo };
  }, [shownZoom, center, onZoomTo]);
  /** Hands the settled zoom to the parent, which redraws the layers once. */
  const commit = useCallback(() => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = null;
    const { zoom: z, onZoomTo: setZoom } = live.current;
    setCommitting(z);
    setZoom?.(z);
    setLiveZoom(null);
  }, []);
  /** Zooms to `next`, keeping the map point under (clientX - panX, clientY - panY) under (clientX, clientY). */
  const zoomAt = useCallback(
    (
      next: number,
      clientX: number,
      clientY: number,
      panX = 0,
      panY = 0,
      settle: "later" | "now" | "none" = "later",
    ) => {
      const element = surface.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const k = 360 / Math.max(1, Math.min(rect.width, rect.height));
      const { zoom: z, center: c } = live.current;
      const z2 = clampZoom(next);
      const px = clientX - rect.left - rect.width / 2;
      const py = clientY - rect.top - rect.height / 2;
      const c2 = {
        x: c.x + ((px - panX) * k) / z - (px * k) / z2,
        y: c.y + ((py - panY) * k) / z - (py * k) / z2,
      };
      live.current = { ...live.current, zoom: z2, center: c2 };
      setCenter(c2);
      setLiveZoom(z2);
      if (commitTimer.current) clearTimeout(commitTimer.current);
      if (settle === "now") commit();
      else if (settle === "later")
        commitTimer.current = setTimeout(commit, 180);
    },
    [commit],
  );
  /** Animates a zoom around a screen point over ~220 ms, then commits it. */
  const glideTo = useCallback(
    (target: number, clientX: number, clientY: number) => {
      if (animation.current) cancelAnimationFrame(animation.current);
      const from = live.current.zoom;
      let start: number | null = null;
      const step = (now: number) => {
        // The clock starts at the first frame. (A frame's timestamp can be
        // earlier than performance.now() when the glide was asked for, which
        // made the first step go backwards: part of the bounce.)
        start ??= now;
        const t = glideProgress(now, start);
        const eased = 1 - (1 - t) ** 3;
        // Geometric interpolation feels even at every zoom level.
        const z = from * (target / from) ** eased;
        zoomAt(z, clientX, clientY, 0, 0, t < 1 ? "none" : "now");
        animation.current = t < 1 ? requestAnimationFrame(step) : null;
      };
      animation.current = requestAnimationFrame(step);
      // Frames can stall (a busy or background page): the zoom still lands.
      const frame = animation.current;
      setTimeout(() => {
        if (animation.current !== null && animation.current === frame) {
          cancelAnimationFrame(frame);
          animation.current = null;
          zoomAt(target, clientX, clientY, 0, 0, "now");
        }
      }, glideFallbackMs);
    },
    [zoomAt],
  );
  // A move set from code: the layers redraw once at the new zoom, and the
  // view glides there (zoom and center together) from where it was.
  useEffect(() => {
    if (!glide) return;
    let start: number | null = null;
    const show = (t: number) => {
      const eased = 1 - (1 - t) ** 3;
      const z = glide.fromZoom * (glide.toZoom / glide.fromZoom) ** eased;
      const c = {
        x: glide.fromCenter.x + (glide.toCenter.x - glide.fromCenter.x) * eased,
        y: glide.fromCenter.y + (glide.toCenter.y - glide.fromCenter.y) * eased,
      };
      live.current = { ...live.current, zoom: t < 1 ? z : glide.toZoom, center: c };
      setCenter(c);
      setLiveZoom(t < 1 ? z : null);
      if (t >= 1) setGlide(null);
    };
    const step = (now: number) => {
      start ??= now;
      const t = glideProgress(now, start);
      show(t);
      glideFrame.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    glideFrame.current = requestAnimationFrame(step);
    // Frames can stall (a busy or background page): the view still lands.
    const fallback = setTimeout(() => {
      if (glideFrame.current) cancelAnimationFrame(glideFrame.current);
      glideFrame.current = null;
      show(1);
    }, glideFallbackMs);
    return () => {
      clearTimeout(fallback);
      if (glideFrame.current) cancelAnimationFrame(glideFrame.current);
    };
  }, [glide]);
  /** The user takes over: a glide from code stops where it is. */
  const stopGlide = useCallback(() => {
    if (glideFrame.current) cancelAnimationFrame(glideFrame.current);
    glideFrame.current = null;
    setGlide(null);
  }, []);
  useEffect(
    () => () => {
      if (commitTimer.current) clearTimeout(commitTimer.current);
      if (animation.current) cancelAnimationFrame(animation.current);
    },
    [],
  );
  useEffect(() => {
    const element = surface.current;
    if (!element || preview) return;
    // Mouse wheel and trackpad pinch (ctrlKey) zoom around the cursor.
    // Safari's trackpad pinch arrives as gesture events; some Safari versions
    // also send ctrl+wheel for the same pinch. While a gesture is running the
    // wheel is ignored, so the two never zoom at once and fight each other.
    let gesturing = false;
    // Only the page is stopped here (no page scroll or browser zoom over the
    // map); the map's own zoom always runs.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (gesturing) return;
      stopGlide();
      zoomAt(wheelZoom(live.current.zoom, e), e.clientX, e.clientY);
    };
    // Touch pinches are handled with pointers, so ignore gestures while fingers are down.
    let gestureStart = 1;
    type GestureEvent = UIEvent & {
      scale: number;
      clientX: number;
      clientY: number;
    };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      stopGlide();
      gesturing = true;
      gestureStart = live.current.zoom;
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
      gesturing = false;
    };
    // Double-click zooms in around the cursor; Shift + double-click zooms out.
    const onDoubleClick = (e: MouseEvent) => {
      e.preventDefault();
      dragged.current = true;
      glideTo(doubleTapZoom(live.current.zoom, e.shiftKey), e.clientX, e.clientY);
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      if (pointers.current.size) return;
      const g = e as GestureEvent;
      zoomAt(gestureStart * g.scale, g.clientX, g.clientY);
    };
    // The full-screen map takes every touch gesture: no page scroll, bounce
    // or browser pinch-zoom behind it (the Home preview never gets here).
    const onTouchMove = (e: TouchEvent) => e.preventDefault();
    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("touchmove", onTouchMove, { passive: false });
    element.addEventListener("gesturestart", onGestureStart);
    element.addEventListener("gesturechange", onGestureChange);
    element.addEventListener("gestureend", onGestureEnd);
    element.addEventListener("dblclick", onDoubleClick);
    return () => {
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("touchmove", onTouchMove);
      element.removeEventListener("gesturestart", onGestureStart);
      element.removeEventListener("gesturechange", onGestureChange);
      element.removeEventListener("gestureend", onGestureEnd);
      element.removeEventListener("dblclick", onDoubleClick);
    };
  }, [preview, zoomAt, stopGlide, glideTo]);
  const endPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const wasPinching = Boolean(pinch.current);
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) {
      // The pinch ended: redraw the layers at the new zoom now.
      if (pinch.current && commitTimer.current) commit();
      pinch.current = null;
    }
    // Double-tap with one finger zooms in, like a native map.
    if (
      e.type === "pointerup" &&
      e.pointerType === "touch" &&
      !wasPinching &&
      d?.id === e.pointerId &&
      !d.moved
    ) {
      const now = Date.now();
      const tap = lastTap.current;
      if (
        tap &&
        now - tap.time < 320 &&
        Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 32
      ) {
        lastTap.current = null;
        dragged.current = true;
        glideTo(doubleTapZoom(live.current.zoom), e.clientX, e.clientY);
      } else lastTap.current = { time: now, x: e.clientX, y: e.clientY };
    }
    // Lifting one finger of a pinch keeps panning with the other.
    const [rest] = pointers.current;
    drag.current = rest
      ? { id: rest[0], x: rest[1].x, y: rest[1].y, moved: true }
      : null;
  };
  const hasBasemap = Boolean(googleMapsWebKey);
  const [basemapStatus, setBasemapStatus] = useState<BasemapStatus>(
    hasBasemap ? "loading" : "unavailable",
  );
  const showAttribution = hasBasemap && basemapStatus === "ready";
  useEffect(() => {
    onBasemapStatus(hasBasemap ? basemapStatus : "unavailable");
  }, [basemapStatus, hasBasemap, onBasemapStatus]);
  const pixelsPerUnit = Math.min(size.width, size.height) / 360;
  const camera = useMemo(
    () => ({
      center: fromMercator(
        projection.x + center.x / projection.scale,
        projection.y + center.y / projection.scale,
      ),
      zoom: Math.log2((projection.scale * shownZoom * pixelsPerUnit) / 256),
    }),
    [center, pixelsPerUnit, projection, shownZoom],
  );
  // Hidden behind a short fade until the first view is right: measured,
  // fitted, and the street tiles drawn (or 1.2 s, so a slow basemap never
  // keeps the roads hidden).
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!measured || !ready) return;
    const timer = setTimeout(() => setWaited(true), 1200);
    return () => clearTimeout(timer);
  }, [measured, ready]);
  // During a tour the roads and wards (bundled with the app) show right away
  // behind the card; the street tiles fill in when they arrive.
  const touring = useFlow((s) => Boolean(s.tour));
  const visible =
    measured &&
    ready &&
    (touring || !hasBasemap || basemapStatus !== "loading" || waited);
  return (
    <div
      data-testid="map-fade"
      data-zoom={shownZoom}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: homeOffset > 0 ? `${-200 * homeOffset}%` : 0,
        overscrollBehavior: "none",
        opacity: visible ? 1 : 0,
        transition: reducedMotion() ? undefined : "opacity 160ms ease-out",
      }}
    >
      {hasBasemap && (
        <GoogleBasemap
          key={retryKey}
          camera={camera}
          type={basemap}
          onStatus={setBasemapStatus}
          passive={preview}
        />
      )}
      <div
        ref={surface}
        style={{
          position: "absolute",
          inset: 0,
          touchAction: preview ? "auto" : "none",
          overscrollBehavior: "none",
          clipPath: showAttribution ? "inset(0 0 26px 0)" : undefined,
          cursor: preview ? undefined : "grab",
          pointerEvents: preview ? "none" : "auto",
        }}
        tabIndex={preview ? undefined : 0}
        data-no-press
        // A named region keyboard users can focus (arrow keys pan, +/- zoom).
        role={preview ? undefined : "region"}
        aria-roledescription={preview ? undefined : "map"}
        aria-label={preview ? undefined : "Interactive road map"}
        onKeyDown={(event) => {
          if (preview || event.target !== event.currentTarget) return;
          const step = 32 / shownZoom;
          switch (event.key) {
            case "ArrowLeft":
              setCenter((c) => ({ ...c, x: c.x - step }));
              break;
            case "ArrowRight":
              setCenter((c) => ({ ...c, x: c.x + step }));
              break;
            case "ArrowUp":
              setCenter((c) => ({ ...c, y: c.y - step }));
              break;
            case "ArrowDown":
              setCenter((c) => ({ ...c, y: c.y + step }));
              break;
            case "+":
            case "=":
              onZoomTo?.(zoomIn(zoom));
              break;
            case "-":
              onZoomTo?.(zoomOut(zoom));
              break;
            default:
              return;
          }
          event.preventDefault();
        }}
        onPointerDown={(e) => {
          if (preview || e.button !== 0) return;
          stopGlide();
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 2) {
            // Second finger down: switch from panning to pinching.
            const [a, b] = [...pointers.current.values()];
            for (const id of pointers.current.keys())
              capture(e.currentTarget, id);
            drag.current = null;
            dragged.current = true;
            pinch.current = {
              dist: Math.hypot(a.x - b.x, a.y - b.y),
              x: (a.x + b.x) / 2,
              y: (a.y + b.y) / 2,
            };
            return;
          }
          if (!e.isPrimary) return;
          dragged.current = false;
          drag.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          if (pointers.current.has(e.pointerId))
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const p = pinch.current;
          if (p && pointers.current.size >= 2) {
            const [a, b] = [...pointers.current.values()];
            const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
            const x = (a.x + b.x) / 2,
              y = (a.y + b.y) / 2;
            zoomAt(
              (live.current.zoom * dist) / Math.max(1, p.dist),
              x,
              y,
              x - p.x,
              y - p.y,
            );
            pinch.current = { dist, x, y };
            return;
          }
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 4) return;
          capture(e.currentTarget, e.pointerId);
          d.moved = dragged.current = true;
          d.x = e.clientX;
          d.y = e.clientY;
          const rect = e.currentTarget.getBoundingClientRect();
          const factor =
            360 /
            (Math.max(1, Math.min(rect.width, rect.height)) *
              live.current.zoom);
          setCenter((c) => ({ x: c.x - dx * factor, y: c.y - dy * factor }));
        }}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          pointers.current.delete(e.pointerId);
          if (!drag.current?.moved) drag.current = null;
        }}
        onClickCapture={(e) => {
          if (dragged.current) {
            e.stopPropagation();
            dragged.current = false;
          }
        }}
      >
        <Svg
          width="100%"
          height="100%"
          // Layers are drawn at the committed zoom; mid-zoom the viewBox
          // scales them (s = shown / committed), so nothing is rebuilt.
          viewBox={(() => {
            const k = shownZoom / zoom;
            const o = 180 - 180 / k;
            return `${o + center.x * zoom} ${o + center.y * zoom} ${360 / k} ${360 / k}`;
          })()}
        >
          <MapViewport.Provider
            value={{
              x: 180 + center.x * zoom,
              y: 180 + center.y * zoom,
              ...size,
              unitsPerPixel: 360 / Math.min(size.width, size.height),
            }}
          >
            {children}
          </MapViewport.Provider>
        </Svg>
      </div>
    </div>
  );
}
/** Captures a pointer, ignoring pointers the browser no longer tracks. */
function capture(element: HTMLElement, pointerId: number) {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // The pointer already ended; nothing to capture.
  }
}
type Focus = {
  x: number;
  y: number;
  key: number;
  shift?: number;
  /** The first view: jump straight there, no glide. */
  instant?: boolean;
};
type Glide = {
  fromZoom: number;
  toZoom: number;
  fromCenter: { x: number; y: number };
  toCenter: { x: number; y: number };
};
// Layout effects warn during the web build's server render; effects don't.
const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
const reducedMotion = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
// Ranked-road widths by emphasis tier (0 = strongest), in SVG units.
const tierWidths = [5, 4.2, 3.4, 2.6];
export type { MapProps } from "./useRoadMapData";
export function RoadMap({
  preview = false,
  desktop = false,
  onBasemapStatus,
  onSelectSegment,
  segments,
  zoom = 1,
  basemap = "roadmap",
  layers: visibleLayers,
  scopeWard,
  crashYear,
  crashYears,
  crashSegmentIds,
  onZoomTo,
  onSelectWard,
  selectedWard,
  basemapRetry = 0,
  homeOffset = 0,
}: MapProps) {
  const state = useFlow(
    useShallow((s) => ({
      crashPointsVisible: s.crashPointsVisible,
      mapReset: s.mapReset,
      mapLayerStyles: s.mapLayerStyles,
      mapWardFills: s.mapWardFills,
      wardOverrides: s.wardOverrides,
      selected: s.selected,
      set: s.set,
    })),
  );
  const {
    c,
    data,
    roads,
    crashPoints,
    markers,
    crashHeat,
    shown,
    rankStyles,
    badgeKind,
    badges,
    overCapacity,
    wardLabels,
  } = useRoadMapData({
    segments,
    preview,
    layers: visibleLayers,
    scopeWard,
    crashYear,
    crashYears,
    crashSegmentIds,
  });
  const crashDots = crashHeat && state.crashPointsVisible;
  // Map labels follow Menu → Settings text size and font.
  const vision = useVision();
  const ls = vision.scale;
  // Small wards sit close together, so ward names stop growing at 120%.
  // Smaller at the normal view, hidden when zoomed out past the city.
  const wardLabelZoom = wardLabelZoomScale(zoom);
  const wardLabelScale = Math.min(ls, 1.2) * wardLabelZoom;
  const labelFont = resolveFontFamily(fonts.bold, vision.font, vision.bold);
  // Segments picked on the map stay put; selections from elsewhere zoom to fit.
  const tapped = useRef<string | null>(null);
  const select = (id: string) => {
    tapped.current = id;
    if (onSelectSegment) onSelectSegment(id);
    else state.set({ selected: id });
  };
  const bounds = useMemo(() => {
    let minLat = Infinity,
      maxLat = -Infinity,
      minLon = Infinity,
      maxLon = -Infinity;
    const include = ([lat, lon]: number[]) => {
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
    };
    data.segments.forEach((s) => s.geometry.forEach(include));
    // The Home preview fits the road segments, so Norman sits in the middle
    // (the ward boundaries reach far east of the roads).
    if (!preview || minLat === Infinity)
      data.wards.forEach((w) => w.rings.forEach((r) => r.forEach(include)));
    if (minLat === Infinity && (crashHeat || crashDots))
      crashPoints.forEach((p) => include(p.point));
    return { minLat, maxLat, minLon, maxLon };
  }, [data, crashPoints, crashHeat, crashDots, preview]);
  const { minLat, maxLat, minLon, maxLon } = bounds;
  const projection = useMemo(() => {
    if (minLat === Infinity) return { x: 0, y: 0, scale: 1 };
    const northwest = mercator([maxLat, minLon]);
    const southeast = mercator([minLat, maxLon]);
    return {
      x: (northwest.x + southeast.x) / 2,
      y: (northwest.y + southeast.y) / 2,
      // The preview leaves even space around the roads on every side.
      scale:
        (preview ? 300 : 320) /
        Math.max(
          southeast.x - northwest.x,
          southeast.y - northwest.y,
          0.000004,
        ),
    };
  }, [minLat, maxLat, minLon, maxLon, preview]);
  const [basemapStatus, setBasemapStatus] = useState<BasemapStatus>(
    googleMapsWebKey ? "loading" : "unavailable",
  );
  // The basemap couldn't load (no connection, or Google Maps failed): say so
  // and offer Retry. Only when a basemap is set up; without one the map is
  // just the road and ward layers, which always draw. Rankings and the rest
  // of the app don't depend on it.
  const online = useFlow((s) => s.online);
  const touringMap = useFlow((s) => Boolean(s.tour));
  const [retry, setRetry] = useState(0);
  const mapFailed =
    Boolean(googleMapsWebKey) &&
    (basemapStatus === "unavailable" || (!online && basemapStatus !== "ready"));
  const retryBasemap = () => {
    setBasemapStatus("loading");
    setRetry((n) => n + 1);
  };
  const reportBasemap = useCallback(
    (status: BasemapStatus) => {
      setBasemapStatus(status);
      onBasemapStatus?.(status);
    },
    [onBasemapStatus],
  );
  const selectedSegment = roads.find((s) => s.id === state.selected);
  const [focus, setFocus] = useState<Focus>();
  const lastSelected = useRef<string | undefined>(undefined);
  const wardScope = preview ? undefined : scopeWard;
  const lastScope = useRef<number | undefined>(undefined);
  /** The view that fits a road: its center and zoom. */
  const roadView = useCallback(
    (segment: { geometry: [number, number][] }) => {
      const points = segment.geometry.map(mercator);
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      const left = Math.min(...xs);
      const right = Math.max(...xs);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      const extent =
        Math.max(right - left, bottom - top, 0.000002) * projection.scale;
      return {
        x: ((left + right) / 2 - projection.x) * projection.scale,
        y: ((top + bottom) / 2 - projection.y) * projection.scale,
        shift: desktop ? 0 : undefined,
        zoom: Math.min(Math.max(200 / extent, 1), 1024),
      };
    },
    [projection, desktop],
  );
  /** The view that fits a ward, or the whole city without one. */
  const wardView = useCallback(
    (ward: number | undefined) => {
      const box = ward ? wardBounds(data.wards, ward) : undefined;
      if (!box) return { x: 0, y: 0, shift: 0, zoom: 1 };
      const [[south, west], [north, east]] = box;
      const a = mercator([north, west]);
      const b = mercator([south, east]);
      const extent = Math.max(b.x - a.x, b.y - a.y) * projection.scale;
      return {
        x: ((a.x + b.x) / 2 - projection.x) * projection.scale,
        y: ((a.y + b.y) / 2 - projection.y) * projection.scale,
        shift: desktop ? 0 : 0.2,
        zoom: Math.min(Math.max((desktop ? 245 : 150) / extent, 1), 64),
      };
    },
    [data.wards, projection, desktop],
  );
  // The first view is worked out before the map is shown: a road opened from
  // elsewhere, else the focused ward, else the whole city. It's applied
  // straight away (no glide), so the map never opens at a default view and
  // then moves. Later changes glide.
  const [fitted, setFitted] = useState(preview);
  const firstView = useRef(true);
  useIsoLayoutEffect(() => {
    if (preview || !firstView.current || minLat === Infinity) return;
    firstView.current = false;
    lastSelected.current = selectedSegment?.id;
    lastScope.current = wardScope;
    const view = selectedSegment ? roadView(selectedSegment) : wardView(wardScope);
    if (view.zoom !== 1 || view.x || view.y) {
      setFocus({ ...view, key: Date.now(), instant: true });
      onZoomTo?.(view.zoom);
    }
    setFitted(true);
  }, [preview, minLat, selectedSegment, wardScope, roadView, wardView, onZoomTo]);
  useEffect(() => {
    const id = selectedSegment?.id;
    if (preview || firstView.current || id === lastSelected.current) return;
    lastSelected.current = id;
    if (!selectedSegment || minLat === Infinity) return;
    if (tapped.current === id) {
      tapped.current = null;
      return;
    }
    const view = roadView(selectedSegment);
    setFocus({ ...view, key: Date.now() });
    onZoomTo?.(view.zoom);
  }, [preview, selectedSegment, minLat, roadView, onZoomTo]);
  // Zoom to the focused ward (or back to the whole city).
  useEffect(() => {
    if (
      preview ||
      firstView.current ||
      wardScope === lastScope.current ||
      minLat === Infinity
    )
      return;
    // Zoom on the next frame, after the panel has rendered the new focus.
    const frame = requestAnimationFrame(() => {
      lastScope.current = wardScope;
      const view = wardView(wardScope);
      setFocus({ ...view, key: Date.now() });
      onZoomTo?.(view.zoom);
    });
    return () => cancelAnimationFrame(frame);
  }, [preview, wardScope, minLat, wardView, onZoomTo]);
  if (minLat === Infinity)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.mapBackground,
          alignItems: "center",
          justifyContent: "center",
          minHeight: 180,
        }}
      >
        <Svg width="100%" height="100%" style={{ position: "absolute" }}>
          <Defs>
            <Pattern
              id="grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <Path
                d="M 40 0 L 0 0 0 40"
                stroke={c.divider}
                strokeWidth="1"
                fill="none"
              />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#grid)" />
        </Svg>
        <View
          style={{ padding: 16, maxWidth: 300, alignItems: "center", gap: 6 }}
        >
          <T heading size={preview ? 18 : 22}>
            Your map will appear here
          </T>
          <T muted size={12} style={{ textAlign: "center" }}>
            Import road segments and ward boundaries to explore Norman.
          </T>
        </View>
      </View>
    );
  const scale = projection.scale * zoom;
  const project = (point: number[]) => {
    const { x, y } = mercator(point);
    return `${180 + (x - projection.x) * scale},${180 + (y - projection.y) * scale}`;
  };
  const unproject = (x: number, y: number) =>
    fromMercator(
      projection.x + (x - 180) / scale,
      projection.y + (y - 180) / scale,
    );
  // The Home preview keeps the default look; the map uses the saved styles.
  const layerStyle = (layer: MapLayer) =>
    preview ? defaultLayerStyle : state.mapLayerStyles[layer];
  // Ward look: the all-wards setting with any per-ward overrides (the Home
  // preview uses them too).
  const wardLook = (ward: number) =>
    wardStyle(state.mapLayerStyles.wards, state.wardOverrides, ward);
  const rankLayer = (kind: RankKind) => (
    <RankLayer
      kind={kind}
      roads={roads}
      styles={rankStyles[kind]}
      project={project}
      widthScale={layerStyle(kind).width}
      onSelect={select}
    />
  );
  const layers: Record<MapLayer, ReactNode> = {
    wards: (
      <G testID="map-layer-wards">
        {data.wards.map((w, i) =>
          w.rings.map((ring, j) => (
            <WebPolygon
              key={`${i}-${j}`}
              points={ring.map(project).join(" ")}
              onClick={() => !preview && onSelectWard?.(w.id)}
              onPress={null}
              fill={c.wardFills[(w.id - 1) % c.wardFills.length]}
              // In a ward view, the other wards fade so the focus ward stands out.
              // Ward colors off: no shading; the boundary lines stay (the
              // Home preview always uses the default look).
              // Each ward's own opacity and border (or the all-wards
              // setting); ward focus fading applies on top.
              fillOpacity={
                !preview && !state.mapWardFills
                  ? 0
                  : wardLook(w.id).opacity *
                    (wardScope && w.id !== wardScope
                      ? c.wardFillOpacity * 0.3
                      : c.wardFillOpacity)
              }
              stroke={
                wardScope && w.id !== wardScope
                  ? c.divider
                  : c.wardStrokes[(w.id - 1) % c.wardStrokes.length]
              }
              strokeWidth={c.wardStrokeWidth * wardLook(w.id).width}
            />
          )),
        )}
        {/* Outline a tapped ward on top of its neighbours' shared edges. */}
        {!preview &&
          data.wards
            .filter((w) => w.id === selectedWard)
            .flatMap((w, i) =>
              w.rings.map((ring, j) => (
                <Polygon
                  key={`selected-ward-${i}-${j}`}
                  points={ring.map(project).join(" ")}
                  fill="none"
                  stroke={c.ink}
                  strokeWidth={2.5}
                  pointerEvents="none"
                />
              )),
            )}
      </G>
    ),
    segments: (
      <G testID="map-layer-segments">
        {roads.map((s) => (
          <WebPolyline
            key={s.id}
            points={s.geometry.map(project).join(" ")}
            fill="none"
            stroke={segmentLengthColor(s.lengthMi, c)}
            strokeWidth={preview ? 1 : 2.5 * layerStyle("segments").width}
            strokeLinecap="round"
            strokeLinejoin="round"
            onClick={() => !preview && select(s.id)}
            onPress={null}
          />
        ))}
      </G>
    ),
    // Changed segments (road changes): a wide purple line under a dashed one.
    changes: (
      <G testID="map-layer-changes">
        {roads
          .filter((s) => (s as { roadChange?: unknown }).roadChange)
          .map((s) => (
            <G key={s.id}>
              <WebPolyline
                points={s.geometry.map(project).join(" ")}
                fill="none"
                stroke={c.roadChangeLine}
                strokeWidth={(preview ? 2 : 7) * layerStyle("changes").width}
                strokeOpacity={0.35}
                strokeLinecap="round"
                strokeLinejoin="round"
                onClick={() => !preview && select(s.id)}
                onPress={null}
              />
              <WebPolyline
                points={s.geometry.map(project).join(" ")}
                fill="none"
                stroke={c.roadChangeLine}
                strokeWidth={(preview ? 1 : 3) * layerStyle("changes").width}
                strokeDasharray="5 3"
                strokeLinejoin="round"
                onClick={() => !preview && select(s.id)}
                onPress={null}
              />
            </G>
          ))}
      </G>
    ),
    // Unranked segments: no count yet (dashed) and collector roads (gray).
    gaps: (
      <G testID="map-layer-gaps">
        {roads.map((s) => {
          const gap = segmentGap(s);
          if (!gap) return null;
          return (
            <WebPolyline
              key={s.id}
              points={s.geometry.map(project).join(" ")}
              fill="none"
              stroke={gap === "collector" ? c.gapCollector : c.gapNoCount}
              strokeWidth={
                (preview ? 1 : gap === "collector" ? 2.5 : 3) *
                layerStyle("gaps").width
              }
              strokeDasharray={gap === "no-count" ? "6 4" : undefined}
              strokeLinejoin="round"
              onClick={() => !preview && select(s.id)}
              onPress={null}
            />
          );
        })}
      </G>
    ),
    combined: rankLayer("combined"),
    vc: rankLayer("vc"),
    collisions: rankLayer("collisions"),
    hotspots: crashHeat ? (
      <G testID="map-layer-hotspots" pointerEvents="none">
        <CrashDensity points={crashPoints} project={project} />
        {crashDots && (
          <CrashPointDots
            points={crashPoints}
            project={project}
            unproject={unproject}
          />
        )}
      </G>
    ) : null,
  };
  // Numbered circles (crash hotspots and ward top-5 badges), in SVG units.
  const circleMarkers = [
    ...(crashHeat
      ? markers.map((m) => ({ ...m, fill: c.crashMarker, kind: "crash" }))
      : []),
    ...badges.map((b) => ({ ...b, fill: c.markerWard, kind: "ward" })),
  ];
  const overLabels = placeOverLabels(
    overCapacity.map((m) => {
      const [x, y] = project(m.point).split(",").map(Number);
      return { m, x, y };
    }),
    circleMarkers.map((marker) => {
      const [cx, cy] = project(marker.point).split(",").map(Number);
      return { cx, cy, r: 10 * Math.max(1, ls) + 2 };
    }),
    88 * ls,
    16 * ls,
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.mapBackground }}>
      <MapSurface
        ready={fitted}
        resetKey={state.mapReset}
        homeOffset={homeOffset}
        retryKey={retry + basemapRetry}
        zoom={zoom}
        preview={preview}
        focus={focus}
        projection={projection}
        basemap={basemap}
        onBasemapStatus={reportBasemap}
        onZoomTo={onZoomTo}
      >
        {[...shown].reverse().map((layer) => (
          // Wards apply their opacity to the fills only (boundaries stay).
          <G
            key={layer}
            opacity={layer === "wards" ? 1 : layerStyle(layer).opacity}
          >
            {layers[layer]}
          </G>
        ))}
        {/* An invisible, wider line over every road, so a tap or click
            near a road picks it (about 18px wide at any zoom). */}
        {!preview && (
          <HitLines roads={roads} project={project} onSelect={select} />
        )}
        {/* The selected road draws above every layer. */}
        {selectedSegment &&
          !preview &&
          [
            { color: c.ink, width: 9 },
            { color: c.primary, width: 5 },
          ].map((line) => (
            <WebPolyline
              key={`selected-${line.width}`}
              points={selectedSegment.geometry.map(project).join(" ")}
              fill="none"
              stroke={line.color}
              strokeWidth={line.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          ))}
        {/* Ward names, so wards never have to be matched by color. */}
        {(wardLabelZoom ? wardLabels : []).map((w) => {
          const [x, y] = project(w.point).split(",").map(Number);
          const faded = wardScope !== undefined && w.id !== wardScope;
          return (
            <G
              key={`ward-label-${w.id}`}
              pointerEvents="none"
              opacity={faded ? 0.5 : 1}
            >
              {[true, false].map((halo) => (
                <SvgText
                  key={String(halo)}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  fontSize={11 * wardLabelScale}
                  fontFamily={labelFont}
                  fill={c.ink}
                  stroke={halo ? c.surface : undefined}
                  strokeWidth={halo ? 3 : undefined}
                  strokeLinejoin="round"
                >
                  {`Ward ${w.id}`}
                </SvgText>
              ))}
            </G>
          );
        })}
        {circleMarkers.map((marker) => {
          const [cx, cy] = project(marker.point).split(",").map(Number);
          return (
            <G
              key={`${marker.kind}-${marker.id}`}
              accessibilityLabel={
                marker.kind === "crash"
                  ? `Citywide crash rank ${marker.rank}`
                  : `${scopeWard === undefined ? "Citywide" : `Ward ${scopeWard}`} ${rankKindLabel[badgeKind ?? "combined"]} rank ${marker.rank}`
              }
            >
              <WebCircle
                cx={cx}
                cy={cy}
                r={22}
                fill="transparent"
                onClick={() => select(marker.id)}
                onPress={null}
              />
              <Circle
                pointerEvents="none"
                cx={cx}
                cy={cy}
                r={10 * Math.max(1, ls)}
                fill={marker.fill}
                stroke={c.markerRing}
                strokeWidth={2}
              />
              <SvgText
                pointerEvents="none"
                x={cx}
                y={cy}
                dy={3.5 * ls}
                textAnchor="middle"
                fill={c.markerText}
                fontSize={10 * ls}
                fontFamily={labelFont}
              >
                {marker.rank}
              </SvgText>
            </G>
          );
        })}
        {/* Over capacity is labeled in words, not only outlined. Labels
            draw above the numbered circles and take the first free spot
            (above, below, right or left of the road); one that would touch
            a circle or another label at this zoom is hidden. */}
        {overLabels.map(({ m, x: lx, y: ly, w, h }) => (
          <G
            key={`over-${m.id}`}
            accessibilityLabel={`Over capacity, V/C ${m.vc.toFixed(2)}`}
          >
            <WebRect
              onClick={() => select(m.id)}
              onPress={null}
              x={lx}
              y={ly}
              width={w}
              height={h}
              rx={h / 2}
              fill={c.ink}
              stroke={c.surface}
              strokeWidth={1}
            />
            <SvgText
              pointerEvents="none"
              x={lx + w / 2}
              y={ly + h - 4.5 * ls}
              textAnchor="middle"
              fill={c.surface}
              fontSize={9.5 * ls}
              fontFamily={labelFont}
            >
              ⚠ Over capacity
            </SvgText>
          </G>
        ))}
      </MapSurface>
      {/* The Home preview shows its own message (its map ignores taps). */}
      {/* During a tour the roads and wards show on their own (no message
          over the map the audience is looking at). */}
      {mapFailed && !preview && !touringMap && (
        <MapLoadError onRetry={retryBasemap} />
      )}
      {!preview &&
        !mapFailed &&
        basemap !== "roadmap" &&
        basemapStatus !== "ready" && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: desktop ? 16 : "48%",
              alignSelf: "center",
              maxWidth: "85%",
              backgroundColor: c.surface,
              padding: 10,
              borderRadius: 12,
            }}
          >
            <T muted size={12}>
              {basemapStatus === "loading"
                ? "Loading satellite imagery…"
                : "Satellite imagery is unavailable. Showing Norman’s road and ward layers."}
            </T>
          </View>
        )}
    </View>
  );
}

const rankKindLabel: Record<RankKind, string> = {
  combined: "combined",
  vc: "V/C",
  collisions: "collision",
};

/** One ranking layer: only its ranked roads, best tiers drawn last. */
function RankLayer({
  kind,
  roads,
  styles,
  project,
  widthScale,
  onSelect,
}: {
  kind: RankKind;
  roads: { id: string; geometry: number[][] }[];
  styles?: Map<string, { color: string; tier: number; overCapacity: boolean }>;
  project: (point: number[]) => string;
  widthScale: number;
  onSelect: (id: string) => void;
}) {
  const c = useTheme();
  if (!styles) return null;
  return (
    <G testID={`map-layer-${kind}`}>
      {roads
        .filter((s) => styles.has(s.id))
        .sort((a, b) => styles.get(b.id)!.tier - styles.get(a.id)!.tier)
        .map((s) => {
          const style = styles.get(s.id)!;
          const width = tierWidths[style.tier] * widthScale;
          const points = s.geometry.map(project).join(" ");
          return (
            <G key={s.id}>
              {style.overCapacity && (
                <WebPolyline
                  points={points}
                  fill="none"
                  stroke={c.ink}
                  strokeWidth={width + 3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              )}
              <WebPolyline
                points={points}
                fill="none"
                stroke={style.color}
                strokeWidth={width}
                strokeLinecap="round"
                strokeLinejoin="round"
                onClick={() => onSelect(s.id)}
                onPress={null}
              />
            </G>
          );
        })}
    </G>
  );
}

/** Invisible wide strokes that catch taps and clicks on roads. */
function HitLines({
  roads,
  project,
  onSelect,
}: {
  roads: { id: string; geometry: number[][] }[];
  project: (point: number[]) => string;
  onSelect: (id: string) => void;
}) {
  const viewport = useContext(MapViewport);
  const width = 18 * viewport.unitsPerPixel;
  return (
    <G testID="map-hit-lines">
      {roads.map((s) => (
        <WebPolyline
          key={`hit-${s.id}`}
          points={s.geometry.map(project).join(" ")}
          fill="none"
          stroke="rgba(0,0,0,0)"
          strokeWidth={width}
          strokeLinecap="round"
          strokeLinejoin="round"
          onClick={() => onSelect(s.id)}
          onPress={null}
        />
      ))}
    </G>
  );
}
