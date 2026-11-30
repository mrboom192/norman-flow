import { useShallow } from "zustand/react/shallow";
import { CrashPointDots, MapViewport } from "./CrashPointDots";
import {
  type ComponentProps,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useRef,
  useEffect,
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
}: {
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
  const [committing, setCommitting] = useState<number | null>(null);
  const [lastZoom, setLastZoom] = useState(zoom);
  const [animateFrom, setAnimateFrom] = useState<number | null>(null);
  if (zoom !== lastZoom) {
    setLastZoom(zoom);
    // Our own commit: nothing to animate. Anything else: glide to it.
    if (committing === zoom) setCommitting(null);
    else if (liveZoom === null) setAnimateFrom(lastZoom);
  }
  const [size, setSize] = useState({ width: 360, height: 360 });
  const [lastFocus, setLastFocus] = useState(focus);
  const [lastReset, setLastReset] = useState(resetKey);
  if (resetKey !== lastReset) {
    setLastReset(resetKey);
    setCenter({ x: 0, y: 0 });
  }
  if (focus !== lastFocus) {
    setLastFocus(focus);
    // Place the focused road in the upper part of the map, above the details sheet.
    if (focus)
      setCenter({
        x: focus.x,
        y:
          focus.y +
          (size.height * (focus.shift ?? 0.22) * 360) /
            Math.max(1, Math.min(size.width, size.height)) /
            zoom,
      });
  }
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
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
  useEffect(() => {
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
      const z2 = Math.min(1024, Math.max(0.5, next));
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
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 220);
        const eased = 1 - (1 - t) ** 3;
        // Geometric interpolation feels even at every zoom level.
        const z = from * (target / from) ** eased;
        zoomAt(z, clientX, clientY, 0, 0, t < 1 ? "none" : "now");
        animation.current = t < 1 ? requestAnimationFrame(step) : null;
      };
      animation.current = requestAnimationFrame(step);
    },
    [zoomAt],
  );
  // A zoom set from outside (buttons, zoom to fit): the layers redraw once
  // at the new zoom, and the view glides there from the old one.
  useEffect(() => {
    if (animateFrom === null) return;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 220);
      const eased = 1 - (1 - t) ** 3;
      const z = animateFrom * (zoom / animateFrom) ** eased;
      live.current = { ...live.current, zoom: t < 1 ? z : zoom };
      setLiveZoom(t < 1 ? z : null);
      if (t >= 1) setAnimateFrom(null);
      animation.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    animation.current = requestAnimationFrame(step);
    return () => {
      if (animation.current) cancelAnimationFrame(animation.current);
    };
  }, [animateFrom, zoom]);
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
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const rate = e.ctrlKey ? 0.01 : 0.0025;
      zoomAt(live.current.zoom * Math.exp(-delta * rate), e.clientX, e.clientY);
    };
    // Safari's trackpad pinch arrives as gesture events instead of ctrl+wheel.
    // Touch pinches are handled with pointers, so ignore gestures while fingers are down.
    let gestureStart = 1;
    type GestureEvent = UIEvent & {
      scale: number;
      clientX: number;
      clientY: number;
    };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureStart = live.current.zoom;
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
    return () => {
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("touchmove", onTouchMove);
      element.removeEventListener("gesturestart", onGestureStart);
      element.removeEventListener("gesturechange", onGestureChange);
    };
  }, [preview, zoomAt]);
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
        glideTo(live.current.zoom * 2, e.clientX, e.clientY);
      } else lastTap.current = { time: now, x: e.clientX, y: e.clientY };
    }
    // Lifting one finger of a pinch keeps panning with the other.
    const [rest] = pointers.current;
    drag.current = rest
      ? { id: rest[0], x: rest[1].x, y: rest[1].y, moved: true }
      : null;
  };
  const [basemapStatus, setBasemapStatus] =
    useState<BasemapStatus>("unavailable");
  const hasBasemap = Boolean(googleMapsWebKey);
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
  return (
    <>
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
          overscrollBehavior: "contain",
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
              onZoomTo?.(Math.min(zoom * 1.4, 1024));
              break;
            case "-":
              onZoomTo?.(Math.max(zoom / 1.4, 0.5));
              break;
            default:
              return;
          }
          event.preventDefault();
        }}
        onPointerDown={(e) => {
          if (preview || e.button !== 0) return;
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
    </>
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
type Focus = { x: number; y: number; key: number; shift?: number };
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
}: MapProps) {
  const state = useFlow(
    useShallow((s) => ({
      crashPointsVisible: s.crashPointsVisible,
      mapReset: s.mapReset,
      mapLayerStyles: s.mapLayerStyles,
      mapWardFills: s.mapWardFills,
      wardOverrides: s.wardOverrides,
      presenting: s.presenting,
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
  useEffect(() => {
    const id = selectedSegment?.id;
    if (preview || id === lastSelected.current) return;
    lastSelected.current = id;
    if (!selectedSegment || minLat === Infinity) return;
    if (tapped.current === id) {
      tapped.current = null;
      return;
    }
    const points = selectedSegment.geometry.map(mercator);
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const extent =
      Math.max(right - left, bottom - top, 0.000002) * projection.scale;
    setFocus({
      x: ((left + right) / 2 - projection.x) * projection.scale,
      y: ((top + bottom) / 2 - projection.y) * projection.scale,
      key: Date.now(),
      shift: desktop ? 0 : undefined,
    });
    onZoomTo?.(Math.min(Math.max(200 / extent, 1), 1024));
  }, [preview, selectedSegment, minLat, projection, desktop, onZoomTo]);
  // Zoom to the focused ward (or back to the whole city).
  const wardScope = preview ? undefined : scopeWard;
  const lastScope = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (preview || wardScope === lastScope.current || minLat === Infinity)
      return;
    // Zoom on the next frame, after the panel has rendered the new focus.
    const frame = requestAnimationFrame(() => {
      lastScope.current = wardScope;
      const box = wardScope ? wardBounds(data.wards, wardScope) : undefined;
      if (!box) {
        setFocus({ x: 0, y: 0, key: Date.now(), shift: 0 });
        onZoomTo?.(1);
        return;
      }
      const [[south, west], [north, east]] = box;
      const a = mercator([north, west]);
      const b = mercator([south, east]);
      const extent = Math.max(b.x - a.x, b.y - a.y) * projection.scale;
      setFocus({
        x: ((a.x + b.x) / 2 - projection.x) * projection.scale,
        y: ((a.y + b.y) / 2 - projection.y) * projection.scale,
        key: Date.now(),
        shift: desktop ? 0 : 0.2,
      });
      onZoomTo?.(Math.min(Math.max((desktop ? 245 : 150) / extent, 1), 64));
    });
    return () => cancelAnimationFrame(frame);
  }, [preview, wardScope, data.wards, minLat, projection, desktop, onZoomTo]);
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
  // Presenting mode draws every line half again as thick.
  const layerStyle = (layer: MapLayer) => {
    const style = preview ? defaultLayerStyle : state.mapLayerStyles[layer];
    return state.presenting ? { ...style, width: style.width * 1.5 } : style;
  };
  // Ward look: the all-wards setting with any per-ward overrides (the Home
  // preview uses them too). Presenting mode thickens the borders.
  const wardLook = (ward: number) => {
    const look = wardStyle(
      state.mapLayerStyles.wards,
      state.wardOverrides,
      ward,
    );
    return state.presenting ? { ...look, width: look.width * 1.5 } : look;
  };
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
    ...badges.map((b) => ({ ...b, fill: c.ink, kind: "ward" })),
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
        resetKey={state.mapReset}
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
                stroke={c.white}
                strokeWidth={2}
              />
              <SvgText
                pointerEvents="none"
                x={cx}
                y={cy}
                dy={3.5 * ls}
                textAnchor="middle"
                fill={c.white}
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
      {mapFailed && !preview && <MapLoadError onRetry={retryBasemap} />}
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
