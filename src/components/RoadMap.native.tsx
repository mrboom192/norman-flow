import { segmentGap } from "../analysis/dataGaps";
import { displayRoad } from "../analysis/roads";
import { useShallow } from "zustand/react/shallow";
import {
  defaultLayerStyle,
  type MapLayer,
  wardLabelScale as wardLabelZoomScale,
  wardStyle,
} from "../analysis/mapLayers";
import { withAlpha } from "../theme/palette";
import type { RankKind } from "../analysis/types";
import type { SegmentStyle } from "../analysis/mapViews";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { crashDensityImage } from "../analysis/crashDensityImage";
import { createCrashLocationIndex } from "../analysis/crashLocationIndex";
import Constants from "expo-constants";
import { heatRadiusPixels, crashClusters } from "../analysis/crashMap";
import { wardBounds } from "../analysis/mapViews";
import { Platform, View } from "react-native";
import MapView, {
  type Region,
  Heatmap,
  Marker,
  Overlay,
  PROVIDER_GOOGLE,
  Polygon,
  Polyline,
} from "react-native-maps";
import { segmentLengthColor, useTheme } from "../theme";
import { useFlow } from "../store/useFlow";
import { useRoadMapData, type MapProps } from "./useRoadMapData";
import { T } from "./ui";
export function RoadMap({
  preview = false,
  onSelectSegment,
  segments,
  zoom = 1,
  basemap = "roadmap",
  layers: visibleLayers,
  scopeWard,
  crashYear,
  crashYears,
  crashSegmentIds,
  onSelectWard,
  selectedWard,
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
    ),
    map = useRef<MapView>(null);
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
  const googleMaps =
    Platform.OS === "android" ||
    (Constants.expoConfig?.extra?.googleMapsIosEnabled === true &&
      Constants.executionEnvironment !== "storeClient");
  const wardScope = preview ? undefined : scopeWard;
  const weightedPoints = useMemo(
    () =>
      crashHeat && googleMaps
        ? crashClusters(crashPoints).map(({ latitude, longitude, count }) => ({
            latitude,
            longitude,
            weight: count,
          }))
        : [],
    [crashPoints, crashHeat, googleMaps],
  );
  const densityImage = useMemo(
    () =>
      crashHeat && !googleMaps
        ? crashDensityImage(crashPoints, c.crashHeatColors)
        : undefined,
    [crashHeat, googleMaps, crashPoints, c.crashHeatColors],
  );
  const crashDots = crashHeat && state.crashPointsVisible;
  const [ready, setReady] = useState(false);
  // Segments picked on the map pan only; selections from elsewhere zoom to fit.
  const tapped = useRef<string | null>(null);
  const select = (id: string) => {
    tapped.current = id;
    if (onSelectSegment) onSelectSegment(id);
    else state.set({ selected: id });
  };
  const [mapSize, setMapSize] = useState({ width: 390, height: 700 });
  const [region, setRegion] = useState<Region>({
    latitude: 35.2226,
    longitude: -97.4395,
    latitudeDelta: 0.25,
    longitudeDelta: 0.25,
  });
  // Ward names: smaller at the normal view, hidden when zoomed out past the
  // city (0.25° of latitude is the whole-city view, zoom 1).
  const wardLabelZoom = wardLabelZoomScale(0.25 / region.latitudeDelta);
  const locationIndex = useMemo(
    () => (crashDots ? createCrashLocationIndex(crashPoints) : undefined),
    [crashDots, crashPoints],
  );
  const sites = useMemo(
    () => locationIndex?.({ ...region, ...mapSize }) ?? [],
    [locationIndex, region, mapSize],
  );
  const selected = roads.find((s) => s.id === state.selected);
  const camera = useRef(region);
  const last = useRef({
    zoom,
    reset: state.mapReset,
    id: undefined as string | undefined,
  });
  useEffect(() => {
    if (preview || !ready) return;
    const previous = last.current;
    last.current = { zoom, reset: state.mapReset, id: selected?.id };
    let next = camera.current;
    if (previous.reset !== state.mapReset) {
      next = {
        latitude: 35.2226,
        longitude: -97.4395,
        latitudeDelta: 0.25,
        longitudeDelta: 0.25,
      };
    } else if (previous.zoom !== zoom) {
      const factor = previous.zoom / zoom;
      next = {
        ...next,
        latitudeDelta: next.latitudeDelta * factor,
        longitudeDelta: next.longitudeDelta * factor,
      };
    } else if (
      selected &&
      previous.id !== selected.id &&
      tapped.current !== selected.id
    ) {
      tapped.current = null;
      map.current?.fitToCoordinates(
        selected.geometry.map(([latitude, longitude]) => ({
          latitude,
          longitude,
        })),
        {
          edgePadding: {
            top: 200,
            right: 70,
            // Keep the road above the half-height details sheet.
            bottom: Math.round(mapSize.height * 0.5),
            left: 50,
          },
          animated: true,
        },
      );
      return;
    } else if (selected && previous.id !== selected.id) {
      tapped.current = null;
      const point =
        selected.geometry[Math.floor(selected.geometry.length / 2)] ??
        selected.start;
      next = { ...next, latitude: point[0], longitude: point[1] };
    } else return;
    camera.current = next;
    map.current?.animateToRegion(next, 250);
  }, [preview, ready, zoom, state.mapReset, selected, mapSize.height]);
  // Zoom to the focused ward (or back to the whole city).
  const lastScope = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (preview || !ready || wardScope === lastScope.current) return;
    lastScope.current = wardScope;
    const box = wardScope ? wardBounds(data.wards, wardScope) : undefined;
    if (!box) {
      const city = {
        latitude: 35.2226,
        longitude: -97.4395,
        latitudeDelta: 0.25,
        longitudeDelta: 0.25,
      };
      camera.current = city;
      map.current?.animateToRegion(city, 250);
      return;
    }
    map.current?.fitToCoordinates(
      box.map(([latitude, longitude]) => ({ latitude, longitude })),
      {
        edgePadding: {
          top: 220,
          right: 60,
          bottom: Math.round(mapSize.height * 0.45),
          left: 40,
        },
        animated: true,
      },
    );
  }, [preview, ready, wardScope, data.wards, mapSize.height]);
  // Google heat tiles stay at z-index zero. Place geometry on either side of them.
  // Apple Maps uses insertion order.
  const hotspotIndex = shown.includes("hotspots")
    ? shown.indexOf("hotspots")
    : shown.length;
  const layerZ = (layer: MapLayer) =>
    (hotspotIndex - shown.indexOf(layer)) * 10;
  // The Home preview keeps the default look; the map uses the saved styles.
  const layerStyle = (layer: MapLayer) =>
    preview ? defaultLayerStyle : state.mapLayerStyles[layer];
  const rankLayer = (kind: RankKind) => (
    <RankLayer
      kind={kind}
      roads={roads}
      styles={rankStyles[kind]}
      zIndex={layerZ(kind)}
      look={layerStyle(kind)}
      onSelect={select}
    />
  );
  const layers: Record<MapLayer, React.ReactNode> = {
    wards: (
      <>
        {data.wards.map((w, i) => (
          <Polygon
            key={i}
            coordinates={w.rings[0].map(([latitude, longitude]) => ({
              latitude,
              longitude,
            }))}
            holes={w.rings
              .slice(1)
              .map((r) =>
                r.map(([latitude, longitude]) => ({ latitude, longitude })),
              )}
            fillColor={withAlpha(
              c.wardFills[(w.id - 1) % c.wardFills.length],
              // In a ward view, the other wards fade so the focus ward stands out.
              // Ward colors off: no shading; the boundary lines stay.
              (!preview && !state.mapWardFills ? 0 : c.wardFillOpacity) *
                (wardScope && w.id !== wardScope ? 0.3 : 1) *
                wardStyle(state.mapLayerStyles.wards, state.wardOverrides, w.id)
                  .opacity,
            )}
            strokeColor={
              wardScope && w.id !== wardScope
                ? c.divider
                : c.wardStrokes[(w.id - 1) % c.wardStrokes.length]
            }
            strokeWidth={
              c.wardStrokeWidth *
              wardStyle(state.mapLayerStyles.wards, state.wardOverrides, w.id)
                .width
            }
            zIndex={layerZ("wards")}
            tappable={!preview && Boolean(onSelectWard)}
            onPress={() => onSelectWard?.(w.id)}
          />
        ))}
        {/* Outline a tapped ward on top of its neighbours' shared edges. */}
        {!preview &&
          data.wards
            .filter((w) => w.id === selectedWard)
            .map((w) => (
              <Polygon
                key={`selected-ward-${w.id}`}
                coordinates={w.rings[0].map(([latitude, longitude]) => ({
                  latitude,
                  longitude,
                }))}
                fillColor="transparent"
                strokeColor={c.ink}
                strokeWidth={3}
                tappable={false}
                zIndex={layerZ("wards") + 1}
              />
            ))}
      </>
    ),
    hotspots: (
      <>
        {densityImage && (
          <Overlay
            bounds={densityImage.bounds}
            image={{ uri: densityImage.uri }}
            opacity={layerStyle("hotspots").opacity}
          />
        )}
        {crashHeat && googleMaps && weightedPoints.length > 0 && (
          <Heatmap
            points={weightedPoints}
            radius={heatRadiusPixels(region.latitudeDelta, mapSize.height)}
            opacity={0.8 * layerStyle("hotspots").opacity}
            gradient={{
              colors: c.crashHeatColors,
              startPoints: [0, 0.25, 0.5, 0.75, 1],
              colorMapSize: 256,
            }}
          />
        )}
      </>
    ),
    segments: (
      <>
        {roads.map((s) => (
          <Polyline
            key={s.id}
            coordinates={s.geometry.map(([latitude, longitude]) => ({
              latitude,
              longitude,
            }))}
            strokeColor={withAlpha(
              segmentLengthColor(s.lengthMi, c),
              layerStyle("segments").opacity,
            )}
            strokeWidth={3 * layerStyle("segments").width}
            zIndex={layerZ("segments")}
            tappable
            onPress={() => select(s.id)}
          />
        ))}
      </>
    ),
    // Changed segments (road changes): a dashed purple line.
    changes: (
      <>
        {roads
          .filter((s) => (s as { roadChange?: unknown }).roadChange)
          .map((s) => (
            <Polyline
              key={`change-${s.id}`}
              coordinates={s.geometry.map(([latitude, longitude]) => ({
                latitude,
                longitude,
              }))}
              strokeColor={withAlpha(c.roadChangeLine, layerStyle("changes").opacity)}
              strokeWidth={5 * layerStyle("changes").width}
              lineDashPattern={[10, 5]}
              zIndex={layerZ("changes")}
              tappable
              onPress={() => select(s.id)}
            />
          ))}
      </>
    ),
    // Unranked segments: no count yet (dashed) and collector roads (gray).
    gaps: (
      <>
        {roads.map((s) => {
          const gap = segmentGap(s);
          if (!gap) return null;
          return (
            <Polyline
              key={`gap-${s.id}`}
              coordinates={s.geometry.map(([latitude, longitude]) => ({
                latitude,
                longitude,
              }))}
              strokeColor={withAlpha(
                gap === "collector" ? c.gapCollector : c.gapNoCount,
                layerStyle("gaps").opacity,
              )}
              strokeWidth={
                (gap === "collector" ? 3 : 4) * layerStyle("gaps").width
              }
              lineDashPattern={gap === "no-count" ? [8, 6] : undefined}
              zIndex={layerZ("gaps")}
              tappable
              onPress={() => select(s.id)}
            />
          );
        })}
      </>
    ),
    combined: rankLayer("combined"),
    vc: rankLayer("vc"),
    collisions: rankLayer("collisions"),
  };
  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        provider={googleMaps ? PROVIDER_GOOGLE : undefined}
        onLayout={(event) =>
          setMapSize({
            width: event.nativeEvent.layout.width,
            height: event.nativeEvent.layout.height,
          })
        }
        onMapReady={() => setReady(true)}
        onRegionChangeComplete={(nextRegion) => {
          camera.current = nextRegion;
          setRegion(nextRegion);
        }}
        style={{ flex: 1 }}
        initialRegion={{
          latitude: 35.2226,
          longitude: -97.4395,
          latitudeDelta: 0.25,
          longitudeDelta: 0.25,
        }}
        mapType={basemap === "roadmap" ? "standard" : basemap}
        scrollEnabled={!preview}
        zoomEnabled={!preview}
        rotateEnabled={!preview && !crashDots && !crashHeat}
        pitchEnabled={!crashDots && !crashHeat}
      >
        {[...shown].reverse().map((layer) => (
          <Fragment key={layer}>{layers[layer]}</Fragment>
        ))}
        {/* An almost invisible, wider line over every road so a tap near a
            road picks it (a fully transparent line may not receive taps). */}
        {!preview &&
          roads.map((s) => (
            <Polyline
              key={`hit-${s.id}`}
              coordinates={s.geometry.map(([latitude, longitude]) => ({
                latitude,
                longitude,
              }))}
              strokeColor="rgba(0,0,0,0.01)"
              strokeWidth={22}
              tappable
              onPress={() => select(s.id)}
              zIndex={990}
            />
          ))}
        {/* The selected road draws above every layer. */}
        {selected &&
          !preview &&
          [
            { color: c.ink, width: 10 },
            { color: c.primary, width: 6 },
          ].map((line) => (
            <Polyline
              key={`selected-${line.width}`}
              coordinates={selected.geometry.map(([latitude, longitude]) => ({
                latitude,
                longitude,
              }))}
              strokeColor={line.color}
              strokeWidth={line.width}
              lineCap="round"
              lineJoin="round"
              tappable={false}
              zIndex={line.width === 10 ? 998 : 999}
            />
          ))}
        {sites.map((site) => (
          <Marker
            key={site.id + ":" + site.count}
            coordinate={{ latitude: site.latitude, longitude: site.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false}
            title={
              site.count === 1
                ? "Crash location"
                : site.count.toLocaleString() + " crashes"
            }
            zIndex={5}
          >
            <View
              style={{
                minWidth: site.count > 1 ? 30 : 9,
                height: site.count > 1 ? 25 : 9,
                borderRadius: 14,
                paddingHorizontal: site.count > 1 ? 5 : 0,
                borderWidth: 1,
                borderColor: c.markerRing,
                backgroundColor: c.crashMarker,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              {site.count > 1 && (
                <T size={11} style={{ color: c.markerText }}>
                  {site.count.toLocaleString()}+
                </T>
              )}
            </View>
          </Marker>
        ))}
        {/* Ward names, so wards never have to be matched by color. */}
        {(wardLabelZoom ? wardLabels : []).map((w) => (
          <Marker
            // The size is part of the key: markers don't redraw on their own.
            key={`ward-label-${w.id}-${wardLabelZoom}`}
            coordinate={{ latitude: w.point[0], longitude: w.point[1] }}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false}
            tappable={false}
            zIndex={4}
            opacity={wardScope !== undefined && w.id !== wardScope ? 0.5 : 1}
          >
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 8,
                backgroundColor: withAlpha(c.surface, 0.85),
              }}
            >
              <T
                size={11 * wardLabelZoom}
                style={{ color: c.ink, fontWeight: "700" }}
              >
                Ward {w.id}
              </T>
            </View>
          </Marker>
        ))}
        {/* Over capacity is labeled in words, not only outlined. */}
        {overCapacity.map((m) => (
          <Marker
            key={`over-${m.id}`}
            coordinate={{ latitude: m.point[0], longitude: m.point[1] }}
            anchor={{ x: 0.5, y: 1.4 }}
            title={`Over capacity, V/C ${m.vc.toFixed(2)}`}
            tracksViewChanges={false}
            zIndex={9}
            onPress={() => select(m.id)}
          >
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 10,
                backgroundColor: c.ink,
                borderWidth: 1,
                borderColor: c.surface,
              }}
            >
              <T size={11} style={{ color: c.surface, fontWeight: "700" }}>
                ⚠ Over capacity
              </T>
            </View>
          </Marker>
        ))}
        {[
          ...(crashHeat
            ? markers.map((m) => ({
                ...m,
                fill: c.crashMarker,
                title: `Citywide crash rank ${m.rank}`,
              }))
            : []),
          ...badges.map((b) => ({
            ...b,
            road: roads.find((s) => s.id === b.id)?.road ?? "",
            fill: c.markerWard,
            title: `${scopeWard === undefined ? "Citywide" : `Ward ${scopeWard}`} ${badgeKind === "vc" ? "V/C" : badgeKind === "collisions" ? "collision" : "combined"} rank ${b.rank}`,
          })),
        ].map((marker) => (
          <Marker
            key={`${marker.title}-${marker.id}`}
            coordinate={{
              latitude: marker.point[0],
              longitude: marker.point[1],
            }}
            title={marker.title}
            description={displayRoad(marker.road)}
            zIndex={10}
            tracksViewChanges={false}
            onPress={() => select(marker.id)}
          >
            <View
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: marker.fill,
                  borderWidth: 2,
                  borderColor: c.markerRing,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <T size={13} style={{ color: c.markerText }}>
                  {marker.rank}
                </T>
              </View>
            </View>
          </Marker>
        ))}
      </MapView>
      {preview && !roads.length && (
        <View
          style={{
            position: "absolute",
            bottom: 18,
            left: 20,
            right: 20,
            backgroundColor: c.surface,
            padding: 14,
            borderRadius: 14,
          }}
        >
          <T muted size={12}>
            Import road segments to display your analysis.
          </T>
        </View>
      )}
    </View>
  );
}

/** One ranking layer: only its ranked roads, better tiers thicker and on top. */
function RankLayer({
  kind,
  roads,
  styles,
  zIndex,
  look,
  onSelect,
}: {
  kind: RankKind;
  roads: { id: string; geometry: number[][] }[];
  styles?: Map<string, SegmentStyle>;
  zIndex: number;
  look: { opacity: number; width: number };
  onSelect: (id: string) => void;
}) {
  const c = useTheme();
  if (!styles) return null;
  return (
    <>
      {roads.flatMap((s) => {
        const style = styles.get(s.id);
        if (!style) return [];
        const coordinates = s.geometry.map(([latitude, longitude]) => ({
          latitude,
          longitude,
        }));
        const width = [7, 6, 5, 4][style.tier] * look.width;
        const z = zIndex + 1 + (3 - style.tier) * 2;
        return [
          ...(style.overCapacity
            ? [
                <Polyline
                  key={`${kind}-${s.id}-over`}
                  coordinates={coordinates}
                  strokeColor={withAlpha(c.ink, look.opacity)}
                  strokeWidth={width + 4}
                  lineCap="round"
                  lineJoin="round"
                  tappable={false}
                  zIndex={z - 1}
                />,
              ]
            : []),
          <Polyline
            key={`${kind}-${s.id}`}
            coordinates={coordinates}
            strokeColor={withAlpha(style.color, look.opacity)}
            strokeWidth={width}
            zIndex={z}
            tappable
            onPress={() => onSelect(s.id)}
          />,
        ];
      })}
    </>
  );
}
