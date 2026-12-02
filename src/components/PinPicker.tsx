// "Drop a pin": a small map of Norman's ward outlines and study roads. Tap to
// place the pin; tap again to move it. For the feedback form only (the main
// map is for the rankings).
import { Minus, Plus } from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import { type LayoutChangeEvent, Pressable, View } from "react-native";
import Svg, { Circle, Path, Polyline } from "react-native-svg";
import type { Coordinate } from "../analysis/types";
import { combine, useFlow } from "../store/useFlow";
import { useTheme } from "../theme";
import { IconButton, T } from "./ui";

/** Zoom levels of the pin map: + and − step through them. */
export const pinZooms = [1, 2, 4, 8] as const;

/**
 * The part of the map shown at `zoom`, centered on (cx, cy) in map pixels but
 * never past the map's edges.
 */
export function pinView(
  width: number,
  height: number,
  zoom: number,
  cx: number,
  cy: number,
) {
  const w = width / zoom,
    h = height / zoom;
  return {
    x: Math.min(width - w, Math.max(0, cx - w / 2)),
    y: Math.min(height - h, Math.max(0, cy - h / 2)),
    w,
    h,
  };
}

type Box = { minLat: number; maxLat: number; minLng: number; maxLng: number };

/** Map space ↔ latitude/longitude for a box drawn `width` × `height` pixels. */
export function pinProjection(box: Box, width: number, height: number) {
  const lngSpan = box.maxLng - box.minLng || 1e-6;
  const latSpan = box.maxLat - box.minLat || 1e-6;
  return {
    toPoint: ([lat, lng]: Coordinate) => ({
      x: ((lng - box.minLng) / lngSpan) * width,
      y: ((box.maxLat - lat) / latSpan) * height,
    }),
    toCoordinate: (x: number, y: number): Coordinate => [
      Math.round((box.maxLat - (y / height) * latSpan) * 1e5) / 1e5,
      Math.round((box.minLng + (x / width) * lngSpan) * 1e5) / 1e5,
    ],
  };
}

export function PinPicker({
  value,
  onChange,
}: {
  value?: { lat: number; lng: number };
  onChange: (pin: { lat: number; lng: number }) => void;
}) {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const inputs = useMemo(() => combine(files), [files]);
  const [width, setWidth] = useState(0);
  // Zoom in to place the pin precisely: + zooms around the pin (or the
  // middle), − zooms back out. Taps still drop the pin where tapped.
  const [zoomIndex, setZoomIndex] = useState(0);
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const area = useRef<React.ComponentRef<typeof View>>(null);
  const box = useMemo<Box | null>(() => {
    const points = [
      ...inputs.wards.flatMap((w) => w.rings.flat()),
      ...inputs.segments.flatMap((s) => s.geometry),
    ];
    if (!points.length) return null;
    const lats = points.map((p) => p[0]),
      lngs = points.map((p) => p[1]);
    return {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    };
  }, [inputs]);
  if (!box) return null;
  // Keep the map's shape true: a degree of longitude is shorter than one of
  // latitude this far north.
  const midLat = ((box.minLat + box.maxLat) / 2) * (Math.PI / 180);
  const aspect =
    ((box.maxLng - box.minLng) * Math.cos(midLat)) / (box.maxLat - box.minLat);
  const height = width ? width / aspect : 0;
  const proj = pinProjection(box, width || 1, height || 1);
  const pin = value ? proj.toPoint([value.lat, value.lng]) : undefined;
  const zoom = pinZooms[zoomIndex];
  const center = focus ?? { x: (width || 1) / 2, y: (height || 1) / 2 };
  const view = pinView(width || 1, height || 1, zoom, center.x, center.y);
  const zoomBy = (step: 1 | -1) => {
    const next = Math.min(pinZooms.length - 1, Math.max(0, zoomIndex + step));
    if (next === zoomIndex) return;
    // Zooming in centers on the pin, if there is one.
    if (step > 0) setFocus(pin ?? { x: view.x + view.w / 2, y: view.y + view.h / 2 });
    if (next === 0) setFocus(null);
    setZoomIndex(next);
  };
  const line = (pts: Coordinate[]) =>
    pts
      .map((p) => {
        const { x, y } = proj.toPoint(p);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  return (
    <View style={{ gap: 6 }}>
      <View
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        style={{
          width: "100%",
          maxWidth: 420,
          borderRadius: 16,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: c.inputBorder,
          backgroundColor: c.dataSurface,
        }}
      >
        {width > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Map of Norman. Tap to drop a pin."
            testID="pin-picker"
            ref={area}
            onPress={(e) => {
              const event = e.nativeEvent as {
                locationX?: number;
                locationY?: number;
                clientX?: number;
                clientY?: number;
                pageX?: number;
                pageY?: number;
              };
              const place = (x: number, y: number) => {
                if (!Number.isFinite(x) || !Number.isFinite(y)) return;
                // From the tap on screen to the map, through the zoomed view.
                const mx = view.x + x / zoom,
                  my = view.y + y / zoom;
                const [lat, lng] = proj.toCoordinate(
                  Math.min(width, Math.max(0, mx)),
                  Math.min(height, Math.max(0, my)),
                );
                onChange({ lat, lng });
              };
              // Phones give the tap's position on the map; browsers give it
              // on the screen, so take away where the map is.
              if (
                Number.isFinite(event.locationX) &&
                Number.isFinite(event.locationY)
              )
                place(event.locationX!, event.locationY!);
              else
                area.current?.measureInWindow((left, top) =>
                  place(
                    (event.clientX ?? event.pageX ?? NaN) - left,
                    (event.clientY ?? event.pageY ?? NaN) - top,
                  ),
                );
            }}
            style={{ width, height }}
          >
            <Svg
              width={width}
              height={height}
              viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
              pointerEvents="none"
            >
              {inputs.wards.map((w) =>
                w.rings.map((ring, i) => (
                  <Path
                    key={`${w.id}-${i}`}
                    d={`M${line(ring)}Z`}
                    fill={c.wardFills[w.id - 1] ?? c.dataSurface}
                    stroke={c.wardStrokes[w.id - 1] ?? c.border}
                    strokeWidth={1 / zoom}
                    opacity={0.7}
                  />
                )),
              )}
              {inputs.segments.map((s) => (
                <Polyline
                  key={s.id}
                  points={line(s.geometry)}
                  fill="none"
                  stroke={c.muted}
                  strokeWidth={1 / zoom}
                />
              ))}
              {pin && (
                <>
                  <Circle cx={pin.x} cy={pin.y} r={9 / zoom} fill={c.danger} opacity={0.25} />
                  <Circle
                    cx={pin.x}
                    cy={pin.y}
                    r={5 / zoom}
                    fill={c.danger}
                    stroke={c.surface}
                    strokeWidth={2 / zoom}
                  />
                </>
              )}
            </Svg>
          </Pressable>
        )}
        {width > 0 && (
          <View
            style={{ position: "absolute", top: 8, right: 8, gap: 6 }}
            pointerEvents="box-none"
          >
            <IconButton
              icon={Plus}
              label="Zoom in on the map"
              onPress={() => zoomBy(1)}
            />
            <IconButton
              icon={Minus}
              label="Zoom out on the map"
              onPress={() => zoomBy(-1)}
            />
          </View>
        )}
      </View>
      <T muted size={12}>
        Tap the map to drop a pin; tap again to move it. Use + to zoom in around the pin.
      </T>
    </View>
  );
}
