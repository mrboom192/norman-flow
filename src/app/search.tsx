import { displayRoad } from "../analysis/roads";
import { visibleCrashPoints } from "../analysis/crashMap";
import type { SegmentResult } from "../analysis/types";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Layers,
  type LucideIcon,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  TriangleAlert,
  X,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { safeTopCss } from "../components/safeTop";
import { roadLabel } from "../analysis/chatRoads";
import { DesktopNav } from "../components/DesktopNav";
import { useDesktopLayout } from "../components/desktopLayout";
import { getTourStep } from "../config/tours";
import { useTourTarget } from "../components/tourTargets";
import { TourSpot } from "../components/TourSpot";
import { zoomIn, zoomOut } from "../components/mapGlide";
import { DatasetBanner } from "../components/DatasetBanner";
import {
  mapLayerInfo,
  setLayerVisible,
  type MapLayer,
  visibleLayers,
} from "../analysis/mapLayers";
import { crashYears } from "../analysis/crashReasons";
import {
  activeFilterCount,
  clearFilter,
  emptyFilters,
  filterChips,
  filterSegments,
  type MapFilters,
} from "../analysis/mapFilters";
import { MapFiltersPanel, rankingLabels } from "../components/MapFiltersPanel";
import { BasemapSettings } from "../components/BasemapSettings";
import { CollapsibleCard } from "../components/CollapsibleCard";
import { DataLayers } from "../components/DataLayers";
import { MapLegend } from "../components/MapLegend";
import { BasemapThumb } from "../components/MapThumbs";
import { RoadSearch } from "../components/RoadSearch";
import { OverCapacityTag, VcChip } from "../components/decor";
import { RoadMap } from "../components/RoadMap";
import { SegmentCard } from "../components/SegmentCard";
import type { BasemapStatus } from "../components/GoogleBasemap";
import { Sheet } from "../components/Sheet";
import { Button, boxRadius, Empty, Row, T, IconButton } from "../components/ui";
import { openRoad } from "../services/roadLinks";
import {
  combine,
  useFlow,
  tourAccessState,
  useIsAdmin,
  useWatchLine,
  visibleGeometry,
} from "../store/useFlow";
import { colors, fonts, format, segmentLengthColor, useTheme } from "../theme";

type MapSheet = "basemap" | "roads" | "filters" | "layers" | "";

export default function SearchScreen() {
  const desktop = useDesktopLayout();
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    state = useFlow(),
    params = useLocalSearchParams<{
      q?: string;
      panel?: string;
      focus?: string;
      /** Deep links (chatbot): a layer to show, a ward to focus, a road. */
      layer?: string;
      ward?: string;
      road?: string;
    }>();
  const [query, setQuery] = useState(params.q ?? ""),
    [basemapStatus, setBasemapStatus] = useState<BasemapStatus>("unavailable"),
    [requestedSheet, setSheetContent] =
      useState<Exclude<MapSheet, "">>("roads"),
    [sheetOpen, setSheetOpen] = useState(false),
    [zoom, setZoom] = useState(1),
    // Map filters (Filters panel). Display only; rankings never change.
    [filters, setFilters] = useState<MapFilters>(emptyFilters),
    [cardOpen, setCardOpen] = useState(false),
    [roadLimit, setRoadLimit] = useState(20),
    // Ward the user tapped on the map (shown in a card and outlined).
    [tappedWard, setTappedWard] = useState<number | undefined>(undefined);
  const scopeWard = state.mapScopeWard,
    crashYear = state.mapCrashYear;
  const tourStep = getTourStep(state.tour, tourAccessState(state));
  const admin = useIsAdmin();
  const mapView = tourStep?.mapView;
  // Tour steps about the map card show it open.
  const cardExpanded = cardOpen || tourStep?.target === "map-summary";
  const sheet = requestedSheet;
  // A tour step can show layers for its explanation without saving them.
  const layers = useMemo(
    () =>
      visibleLayers(state.mapLayerOrder, {
        ...state.mapLayersVisible,
        ...mapView?.layers,
      }),
    [state.mapLayerOrder, state.mapLayersVisible, mapView?.layers],
  );
  const basemap =
    state.basemap === "satellite"
      ? state.basemapLabels
        ? "hybrid"
        : "satellite"
      : "roadmap";
  const searchTarget = useTourTarget("map-search");
  const modesTarget = useTourTarget("map-modes");
  const toolsTarget = useTourTarget("map-tools");
  const [lastQuery, setLastQuery] = useState(params.q),
    [lastReset, setLastReset] = useState(state.mapReset);
  if (params.q !== lastQuery) {
    setLastQuery(params.q);
    setQuery(params.q ?? "");
  }
  if (state.mapReset !== lastReset) {
    setLastReset(state.mapReset);
    setTappedWard(undefined);
    setZoom(1);
    setQuery("");
    setFilters(emptyFilters);
  }
  const selected = state.results?.segments.find((s) => s.id === state.selected);
  const panelScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const summaryTarget = useTourTarget(
    "map-summary",
    desktop ? panelScroll : undefined,
  );
  const pendingNavigation = useRef<(() => void) | null>(null);
  const setSheet = useCallback((next: MapSheet) => {
    if (next) setSheetContent(next);
    setSheetOpen(Boolean(next));
  }, []);
  // A tour step can open Data layers or Filters to show what it describes,
  // and closes it again when the tour moves on.
  const tourPanel = tourStep?.mapPanel;
  // Starts at none, so a step that opens the map opens its panel too.
  const [lastTourPanel, setLastTourPanel] = useState<typeof tourPanel>(undefined);
  if (tourPanel !== lastTourPanel) {
    setLastTourPanel(tourPanel);
    if (tourPanel) {
      setSheetContent(tourPanel);
      setSheetOpen(true);
    } else if (lastTourPanel) setSheetOpen(false);
  }
  // A selected road shows in a small card (SegmentCard), not the big sheet.
  // Leaving the map closes any open sheet.
  useFocusEffect(useCallback(() => () => setSheet(""), [setSheet]));
  // /search?layer=hotspots&ward=5 (chatbot "See Ward 5 crash hotspots"):
  // turns that layer on, focuses and zooms to the ward, and selects a road.
  useEffect(() => {
    const { layer, ward, road } = params;
    if (!layer && !ward && !road) return;
    const st = useFlow.getState();
    let visible = st.mapLayersVisible;
    if (layer && layer in mapLayerInfo)
      visible = setLayerVisible(visible, layer as MapLayer, true);
    const w = Number(ward);
    const focus = w >= 1 && w <= 8 ? w : undefined;
    // A ward focus needs the ward boundaries to show.
    if (focus) visible = setLayerVisible(visible, "wards", true);
    st.set({
      mapLayersVisible: visible,
      ...(ward && { mapScopeWard: focus }),
      ...(road && { selected: road }),
    });
    router.setParams({ layer: undefined, ward: undefined, road: undefined });
    // Only when the link's parameters change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.layer, params.ward, params.road]);
  useEffect(() => {
    if (params.panel === "layers") {
      // "?focus=wards" (chatbot buttons) scrolls Data layers to that card.
      if (params.focus && params.focus in mapLayerInfo)
        state.set({ layersFocus: params.focus as MapLayer });
      // Present the sheet after the map screen has mounted and received focus.
      const frame = requestAnimationFrame(() => {
        openLayers();
        router.setParams({ panel: undefined, focus: undefined });
      });
      return () => cancelAnimationFrame(frame);
    }
    // openLayers only reads the layout, which is stable for a mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.panel, setSheet]);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (sheetOpen) {
            setSheetOpen(false);
            return true;
          }
          if (!router.canGoBack()) {
            router.replace("/");
            return true;
          }
          return false;
        },
      );
      return () => subscription.remove();
    }, [sheetOpen]),
  );
  // On a computer, Data layers and Filters open as a panel on the right of
  // the map, beside its buttons; phones use a sheet (and the Layers page).
  const sidePanel =
    desktop && sheetOpen && (sheet === "filters" || sheet === "layers");
  useEffect(() => {
    if (!sidePanel || Platform.OS !== "web") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidePanel]);
  // Data layers is a sheet on desktop and its own page on phones.
  function openLayers() {
    if (desktop) setSheet("layers");
    else navigateAfterClose(() => router.push("/layers"));
  }
  function navigateAfterClose(action: () => void) {
    if (!sheetOpen || sidePanel) {
      setSheetOpen(false);
      action();
      return;
    }
    pendingNavigation.current = action;
    setSheet("");
  }
  // Every road on the map before filters, then the filtered ones.
  const onMap = useMemo(() => {
    const visibleSegments = new Set(
      visibleGeometry(state.files).segments.map((s) => s.id),
    );
    return (
      state.results?.segments.filter((s) => visibleSegments.has(s.id)) ?? []
    );
  }, [state.files, state.results]);
  const watchLine = useWatchLine();
  const searchable = useMemo(
    () => filterSegments(onMap, state.results, filters, watchLine),
    [onMap, state.results, filters, watchLine],
  );
  const segmentFilterOn =
    activeFilterCount({ ...filters, crashYears: undefined }) > 0;
  const yearBounds = useMemo(() => {
    const years = crashYears(visibleCrashPoints(state.files));
    return years.length
      ? ([years[0], years[years.length - 1]] as [number, number])
      : undefined;
  }, [state.files]);
  // Norman streets named on crash reports, for "not one of our segments".
  const otherStreets = useMemo(() => {
    const names = new Set<string>();
    for (const p of combine(state.files).crashPoints ?? [])
      for (const n of [p.street, p.crossStreet])
        if (n)
          names.add(displayRoad(n.replace(/^(N|S|E|W|NE|NW|SE|SW)\s+/i, "")));
    return [...names].sort();
  }, [state.files]);
  const matching = useMemo(() => {
    const term = query.trim().toLowerCase();
    const ward = /^ward\s*([1-8])$/.exec(term);
    return searchable.filter(
      (segment) =>
        segment.road.toLowerCase().includes(term) ||
        displayRoad(segment.road).toLowerCase().includes(term) ||
        (ward && segment.wards.includes(Number(ward[1]))),
    );
  }, [searchable, query]);
  const crashSegmentIds = useMemo(
    () =>
      segmentFilterOn || query ? new Set(matching.map((s) => s.id)) : undefined,
    [segmentFilterOn, query, matching],
  );
  const range = filters.crashYears;
  const crashCount = useMemo(
    () =>
      visibleCrashPoints(state.files, crashSegmentIds).filter(
        (p) =>
          (crashYear === undefined || p.year === crashYear) &&
          (!range || (p.year >= range[0] && p.year <= range[1])),
      ).length,
    [state.files, crashSegmentIds, crashYear, range],
  );
  const chips = filterChips(filters, rankingLabels[filters.ranking]);

  const float: ViewStyle = { boxShadow: c.floatShadow };
  const gutter = {
    left: Math.max(16, insets.left),
    right: Math.max(16, insets.right),
  };
  const wardLabel = (s: SegmentResult) =>
    `Ward ${s.wardMajority || s.wards.join(", ") || "N/A"}`;

  const map = (
    <View style={StyleSheet.absoluteFill}>
      <RoadMap
        segments={matching}
        zoom={zoom}
        desktop={desktop}
        onBasemapStatus={setBasemapStatus}
        basemap={basemap}
        layers={layers}
        scopeWard={scopeWard}
        homeOffset={desktop ? 0 : (mapView?.lowerCity ?? 0)}
        crashYear={crashYear}
        crashYears={filters.crashYears}
        crashSegmentIds={crashSegmentIds}
        onZoomTo={setZoom}
        onSelectSegment={(id) => {
          // Highlight it and show the small card; zoom and pan stay put.
          setTappedWard(undefined);
          state.set({ selected: id });
        }}
        selectedWard={tappedWard}
        onSelectWard={setTappedWard}
      />
    </View>
  );
  const panelCollapsed = useFlow((st) => st.mapPanelCollapsed);
  const basemapButton = (
    <Pressable
      {...modesTarget}
      accessibilityRole="button"
      accessibilityLabel={`Map style, ${state.basemap === "satellite" ? "Satellite" : "Map"}`}
      onPress={() => setSheet("basemap")}
      style={({ pressed }) => ({
        width: 50,
        height: 50,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: c.surface,
        overflow: "hidden",
        boxShadow: c.floatShadow,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <BasemapThumb
        // Show the type you'd switch to, like a map app's basemap button.
        type={state.basemap === "satellite" ? "map" : "satellite"}
        size={46}
      />
    </Pressable>
  );
  const mapTools = (
    <View
      {...toolsTarget}
      style={{
        width: 48,
        borderRadius: 24,
        backgroundColor: c.surface,
        overflow: "hidden",
        ...float,
      }}
    >
      <TourSpot id="map-layers">
        <StackButton icon={Layers} label="Data layers" onPress={openLayers} />
      </TourSpot>
      <StackButton
        icon={SlidersHorizontal}
        label="Map filters"
        badge={activeFilterCount(filters)}
        onPress={() => setSheet("filters")}
      />
      <TourSpot id="map-zoom">
      <StackButton
        icon={RotateCcw}
        label="Reset view"
        onPress={() => {
          setZoom(1);
          setQuery("");
          state.set({
            selected: null,
            mapReset: state.mapReset + 1,
            mapScopeWard: undefined,
            mapCrashYear: undefined,
          });
        }}
      />
      <View
        style={{
          height: 1,
          marginHorizontal: 10,
          backgroundColor: c.divider,
        }}
      />
      <StackButton
        icon={Plus}
        label="Zoom in"
        onPress={() => setZoom(zoomIn)}
      />
      <StackButton
        icon={Minus}
        label="Zoom out"
        onPress={() => setZoom(zoomOut)}
      />
      </TourSpot>
    </View>
  );
  const controls = (
    <View
      pointerEvents="box-none"
      style={{
        ...(!desktop && {
          position: "absolute",
          // 16px below the status-bar strip (on the web the strip is the
          // CSS safe-area height, at least 12px on iPhones); the side
          // column (layers, filters, reset, zoom) sits inside this block,
          // so it moves down by the same amount.
          top:
            Platform.OS === "web"
              ? (`calc(${safeTopCss} + 16px)` as unknown as number)
              : insets.top + 16,
          ...gutter,
        }),
        gap: 10,
        zIndex: 10,
      }}
    >
      <View
        {...searchTarget}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          zIndex: 2,
        }}
      >
        {!desktop && (
          <RoundButton
            icon={ArrowLeft}
            label="Back from map"
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace("/");
            }}
          />
        )}
        <RoadSearch
          demoQuery={tourStep?.searchDemo}
          value={query}
          segments={searchable}
          otherStreets={otherStreets}
          onChoose={(term) => {
            setQuery(term);
            state.set({ selected: null });
            setTappedWard(undefined);
            setRoadLimit(20);
            if (term) setSheet("roads");
          }}
        />
        {!desktop && basemapButton}
      </View>
      {desktop && (
        <DatasetBanner style={{ borderRadius: 14, boxShadow: c.floatShadow }} />
      )}
      {tappedWard !== undefined && (
        <WardCard
          ward={tappedWard}
          onClose={() => setTappedWard(undefined)}
          onSeeRankings={() => {
            state.set({ ward: tappedWard });
            navigateAfterClose(() => router.dismissTo("/ranks"));
          }}
        />
      )}
      <View
        pointerEvents="box-none"
        style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}
      >
        <View
          pointerEvents="box-none"
          style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 }}
        >
          {chips.map((chip) => (
            <FilterPill
              key={chip.key}
              label={chip.label}
              onRemove={() => setFilters(clearFilter(filters, chip.key))}
            />
          ))}
        </View>
        {!desktop && (
          <View pointerEvents="box-none" style={{ alignItems: "flex-end" }}>
            {mapTools}
          </View>
        )}
      </View>
    </View>
  );
  const summaryBody = (
    <>
      <View style={{ gap: 8 }}>
        <Row>
          <T heading size={15} style={{ flex: 1 }}>
            {matching.length
              ? `${matching.length.toLocaleString()} road segment${matching.length === 1 ? "" : "s"}`
              : "Road segments"}
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open data layers"
            onPress={openLayers}
            style={{ minHeight: 32, justifyContent: "center" }}
          >
            <T
              size={13}
              style={{ fontFamily: fonts.bold, color: c.primaryText }}
            >
              Layers
            </T>
          </Pressable>
          {!desktop && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Collapse map details"
              onPress={() => setCardOpen(false)}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                marginLeft: 4,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.dataSurface,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <ChevronDown size={18} color={c.ink} />
            </Pressable>
          )}
        </Row>
        {!desktop && <DatasetBanner />}
        <MapLegend
          layers={layers}
          segments={matching}
          scopeWard={scopeWard}
          crashCount={crashCount}
        />
      </View>
      {!matching.length && (
        <T muted size={12}>
          {state.results?.segments.length
            ? "No visible roads match. Clear your search or filters, or check the map layers."
            : "Import road segments to display your analysis."}
        </T>
      )}
      {selected ? (
        <Pressable
          onPress={() => setSheet("roads")}
          accessibilityRole="button"
          accessibilityLabel={`View ${displayRoad(selected.road)} details`}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            padding: 12,
            borderRadius: 18,
            backgroundColor: c.dataSurface,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <View
            style={{
              width: 6,
              alignSelf: "stretch",
              borderRadius: 3,
              backgroundColor: c.primary,
            }}
          />
          <View style={{ flex: 1 }}>
            <T heading size={16}>
              {displayRoad(selected.road)}
            </T>
            <T muted size={11}>
              {[
                `Segment ${selected.index} of ${selected.of}`,
                wardLabel(selected),
                selected.vc != null && `V/C ${format(selected.vc, 2)}`,
                selected.collisions != null &&
                  `${format(selected.collisions)} crashes`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </T>
          </View>
          <ChevronRight size={20} color={c.muted} />
        </Pressable>
      ) : (
        <Button
          label="Explore road segments"
          onPress={() => setSheet("roads")}
        />
      )}
    </>
  );
  const mapSummary = desktop ? (
    <View
      {...summaryTarget}
      style={{
        backgroundColor: c.surface,
        borderRadius: boxRadius,
        padding: 16,
        gap: 12,
        ...float,
      }}
    >
      {summaryBody}
    </View>
  ) : (
    <View
      {...summaryTarget}
      pointerEvents="box-none"
      style={{
        position: "absolute",
        bottom: insets.bottom + (basemapStatus === "ready" ? 32 : 16),
        ...gutter,
        alignItems: "flex-end",
      }}
    >
      <CollapsibleCard
        open={cardExpanded}
        onOpen={() => setCardOpen(true)}
        label={selected ? displayRoad(selected.road) : "Map details"}
        selected={Boolean(selected)}
      >
        {summaryBody}
      </CollapsibleCard>
    </View>
  );
  const panelTitle =
    sheet === "basemap"
      ? "Map style"
      : sheet === "filters"
        ? "Filter the map"
        : sheet === "layers"
          ? "Data layers"
          : selected
            ? displayRoad(selected.road)
            : "Road segments";
  const panel =
    sheet === "basemap" ? (
      <BasemapSettings
        status={Platform.OS === "web" ? basemapStatus : "ready"}
      />
    ) : sheet === "roads" ? (
      selected ? (
        <>
          <Row>
            <T muted size={13} style={{ flex: 1 }}>
              Segment {selected.index} of {selected.of} · {wardLabel(selected)}
            </T>
            <Pressable
              onPress={() => state.set({ selected: null })}
              accessibilityRole="button"
              accessibilityLabel="Back to all road segments"
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <T
                size={13}
                style={{ fontFamily: fonts.bold, color: c.primaryText }}
              >
                All roads
              </T>
            </Pressable>
          </Row>
          <Row style={{ gap: 10, alignItems: "stretch" }}>
            <Metric
              value={format(selected.vc, 2)}
              label="V/C ratio"
              chip={selected.vc}
              tag={(selected.vc ?? 0) >= 1}
            />
            <Metric value={format(selected.maxVolume)} label="Max traffic" />
            <Metric value={format(selected.collisions)} label="Collisions" />
          </Row>
          {selected.laneCoverage != null && selected.laneCoverage < 100 && (
            <View
              style={{
                flexDirection: "row",
                gap: 10,
                alignItems: "center",
                backgroundColor: c.chipTint,
                padding: 12,
                borderRadius: 16,
              }}
            >
              <TriangleAlert size={18} color={c.primaryDeep} />
              <T size={12} style={{ flex: 1, color: c.primaryDeep }}>
                Lane count only mapped for {selected.laneCoverage}% of this
                segment. Check the aerial view.
              </T>
            </View>
          )}
          <View
            style={{
              backgroundColor: c.dataSurface,
              borderRadius: 22,
              paddingHorizontal: 16,
            }}
          >
            {[
              ...(selected.preparedStatus
                ? [
                    [
                      "Status",
                      !selected.rankable ||
                      selected.maxVolume === undefined ||
                      selected.summarySource
                        ? selected.preparedStatus
                        : "Traffic available",
                    ],
                    ...(selected.laneSource
                      ? [["Lane source", selected.laneSource]]
                      : []),
                  ]
                : []),
              ["Segment length", `${selected.lengthMi.toFixed(2)} mi`],
              ["Total street length", `${selected.roadTotalMi.toFixed(2)} mi`],
              [
                selected.preparedStatus ? "Lanes" : "Lanes (GIS)",
                `${format(selected.lanes)} · ${selected.travelDirection || "direction unknown"}`,
              ],
              [
                "Wards touched",
                selected.wards
                  .map(
                    (w) =>
                      `${w}${w === selected.wardMajority ? " (majority)" : ""}`,
                  )
                  .join(", ") || "N/A",
              ],
              ["Start", selected.start.join(", ")],
              ["End", selected.end.join(", ")],
            ].map(([label, value], i) => (
              <Row
                key={label}
                style={{
                  minHeight: 46,
                  gap: 16,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.divider,
                }}
              >
                <T muted size={13}>
                  {label}
                </T>
                <T
                  size={13}
                  style={{
                    fontFamily: fonts.bold,
                    flexShrink: 1,
                    textAlign: "right",
                  }}
                >
                  {value}
                </T>
              </Row>
            ))}
          </View>
          <Button
            label="Road details"
            onPress={() => navigateAfterClose(() => openRoad(selected.id))}
          />
          <Button
            outline
            label="See its rank"
            onPress={() => {
              // Stay in the ward already shown on Rankings when the
              // segment is in it; otherwise use its first ward.
              const ward = selected.wards.includes(state.ward)
                ? state.ward
                : (selected.wards[0] ?? state.ward);
              state.set({
                ward,
                rankFocus: {
                  id: selected.id,
                  ward,
                  key: (state.rankFocus?.key ?? 0) + 1,
                },
              });
              navigateAfterClose(() => router.dismissTo("/ranks"));
            }}
          />
        </>
      ) : matching.length ? (
        <>
          {!desktop && (
            <T muted size={13}>
              {matching.length.toLocaleString()} segment
              {matching.length === 1 ? "" : "s"} · tap one to inspect it
            </T>
          )}
          <View>
            {matching.slice(0, desktop ? roadLimit : 20).map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => state.set({ selected: s.id })}
                accessibilityRole="button"
                accessibilityLabel={`${roadLabel(s)}, segment ${s.index} of ${s.of}`}
                style={({ pressed }) => ({
                  minHeight: 60,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.divider,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <View
                  style={{
                    width: 6,
                    height: 32,
                    borderRadius: 3,
                    backgroundColor: segmentLengthColor(s.lengthMi, c),
                  }}
                />
                <View style={{ flex: 1 }}>
                  <T size={14} style={{ fontFamily: fonts.bold }}>
                    {roadLabel(s)}
                  </T>
                  <T muted size={12}>
                    Segment {s.index} of {s.of} · {wardLabel(s)} ·{" "}
                    {s.lengthMi.toFixed(2)} mi
                  </T>
                </View>
                <ChevronRight size={18} color={c.muted} />
              </Pressable>
            ))}
          </View>
          {desktop && matching.length > roadLimit && (
            <Button
              outline
              label="Show more roads"
              onPress={() => setRoadLimit((n) => n + 20)}
            />
          )}
          {!desktop && matching.length > 20 && (
            <T muted size={12} style={{ textAlign: "center" }}>
              Showing 20 of {matching.length.toLocaleString()}. Search to narrow
              the list.
            </T>
          )}
        </>
      ) : (
        <Empty
          title={
            state.results ? "No matching roads" : "Explore your road network"
          }
          body={
            state.results
              ? "Try clearing your search or filters."
              : "Add a KML or KMZ file to put Norman’s segments and wards on the map."
          }
          action={
            admin
              ? () => navigateAfterClose(() => router.push("/import"))
              : undefined
          }
        />
      )
    ) : sheet === "filters" ? (
      <MapFiltersPanel
        filters={filters}
        onChange={setFilters}
        shown={matching.length}
        total={onMap.length}
        yearBounds={yearBounds}
        onDone={desktop ? undefined : () => setSheet("")}
      />
    ) : (
      <DataLayers
        desktop={desktop}
        segments={matching}
        onSelect={(id) => {
          state.set({ selected: id });
          setSheet("roads");
        }}
        onAddFiles={() => navigateAfterClose(() => router.push("/import"))}
      />
    );

  // A tapped road: highlighted on the map with a small card.
  const segmentCard =
    selected && !(sheetOpen && sheet === "roads") ? (
      <TourSpot id="map-card">
        <SegmentCard
          segment={selected}
          results={state.results}
          onClose={() => state.set({ selected: null })}
          onDetails={() => navigateAfterClose(() => openRoad(selected.id))}
        />
      </TourSpot>
    ) : null;
  const overlay = (
    <Sheet
      visible={sheetOpen && !sidePanel}
      title={panelTitle}
      onClose={() => setSheet("")}
      onDismiss={() => {
        const navigate = pendingNavigation.current;
        pendingNavigation.current = null;
        navigate?.();
      }}
    >
      {panel}
    </Sheet>
  );
  if (desktop) {
    return (
      <View
        testID="map-screen"
        style={[
          StyleSheet.absoluteFill,
          { flexDirection: "row", backgroundColor: c.background },
          screenLock,
        ]}
      >
        <DesktopNav />
        <View style={{ flex: 1, minWidth: 0 }}>
          {overlay}
          <View
            style={{
              flex: 1,
              minHeight: 0,
              flexDirection: "row",
              gap: 20,
              padding: 16,
            }}
          >
            <View
              style={{
                flex: 1,
                minWidth: 0,
                overflow: "hidden",
                borderRadius: boxRadius,
                backgroundColor: c.mapBackground,
              }}
            >
              {map}
              <View
                pointerEvents="box-none"
                style={{
                  position: "absolute",
                  top: 16,
                  right: 16,
                  alignItems: "flex-end",
                  gap: 10,
                }}
              >
                {panelCollapsed && (
                  <RoundButton
                    icon={PanelRightOpen}
                    label="Show the Explore Norman panel"
                    onPress={() => state.set({ mapPanelCollapsed: false })}
                  />
                )}
                {basemapButton}
                {mapTools}
              </View>
              {sidePanel && (
                <View
                  accessibilityLabel={panelTitle}
                  style={{
                    position: "absolute",
                    top: 16,
                    bottom: 16,
                    // Just left of the map's buttons.
                    right: 16 + 50 + 12,
                    width: 380,
                    borderRadius: 20,
                    backgroundColor: c.surface,
                    overflow: "hidden",
                    ...float,
                  }}
                >
                  <Row
                    style={{
                      paddingLeft: 18,
                      paddingRight: 8,
                      paddingVertical: 6,
                      borderBottomWidth: 1,
                      borderColor: c.divider,
                    }}
                  >
                    <T heading size={18} style={{ flex: 1 }}>
                      {panelTitle}
                    </T>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Close ${panelTitle}`}
                      onPress={() => setSheet("")}
                      style={({ pressed }) => ({
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: pressed
                          ? c.dataSurface
                          : "transparent",
                      })}
                    >
                      <X size={20} color={c.ink} />
                    </Pressable>
                  </Row>
                  <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={{ padding: 16, gap: 14 }}
                    keyboardShouldPersistTaps="handled"
                  >
                    {panel}
                  </ScrollView>
                </View>
              )}
              {segmentCard && (
                <View
                  pointerEvents="box-none"
                  style={{
                    position: "absolute",
                    left: 16,
                    bottom: 16,
                    width: 360,
                  }}
                >
                  {segmentCard}
                </View>
              )}
            </View>
            {/* The Explore Norman panel; hide it to give the map the screen
                (saved on the device). The map's own buttons stay. */}
            {!panelCollapsed && (
              <View style={{ width: 368, minHeight: 0, gap: 16 }}>
                <Row>
                  <T heading size={28} style={{ flex: 1 }}>
                    Explore Norman
                  </T>
                  <IconButton
                    icon={PanelRightClose}
                    label="Hide the Explore Norman panel"
                    onPress={() => state.set({ mapPanelCollapsed: true })}
                  />
                </Row>
                {controls}
                <ScrollView
                  ref={panelScroll}
                  style={{ flex: 1, minHeight: 0 }}
                  contentContainerStyle={{ gap: 16, paddingBottom: 20 }}
                  keyboardShouldPersistTaps="handled"
                >
                  {mapSummary}
                </ScrollView>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }
  return (
    // Fills the screen box absolutely: coming back from Layers, a road page
    // or another screen never leaves it with a collapsed width.
    <View
      testID="map-screen"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: c.mapBackground },
        screenLock,
      ]}
    >
      {map}
      {controls}
      {segmentCard ? (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            bottom: insets.bottom + 16,
            ...gutter,
          }}
        >
          {segmentCard}
        </View>
      ) : (
        mapSummary
      )}
      {overlay}
    </View>
  );
}

function RoundButton({
  icon: Icon,
  label,
  onPress,
  badge = 0,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} active` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 50,
        height: 50,
        borderRadius: 25,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.surface,
        boxShadow: c.floatShadow,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Icon size={20} color={c.ink} />
      {badge > 0 && (
        <View
          style={{
            position: "absolute",
            top: 2,
            right: 2,
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            paddingHorizontal: 4,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.primary,
          }}
        >
          <T size={10} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
            {badge}
          </T>
        </View>
      )}
    </Pressable>
  );
}

function StackButton({
  icon: Icon,
  label,
  onPress,
  badge = 0,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} active` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 46,
        minWidth: 44,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? c.dataSurface : "transparent",
      })}
    >
      <Icon size={19} color={c.ink} />
      {badge > 0 && (
        <View
          style={{
            position: "absolute",
            top: 5,
            right: 5,
            minWidth: 16,
            height: 16,
            borderRadius: 8,
            paddingHorizontal: 3,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.primary,
          }}
        >
          <T size={9} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
            {badge}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** Which ward the user tapped, with its counts and a shortcut to its rankings. */
function WardCard({
  ward,
  onClose,
  onSeeRankings,
}: {
  ward: number;
  onClose: () => void;
  onSeeRankings: () => void;
}) {
  const c = useTheme(),
    results = useFlow((s) => s.results);
  const segments =
    results?.segments.filter((s) => s.wards.includes(ward)).length ?? 0;
  const ranked = results?.wards[ward]?.vc.length ?? 0;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
        borderRadius: 18,
        backgroundColor: c.surface,
        boxShadow: c.floatShadow,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 2,
          borderColor: c.wardStrokes[(ward - 1) % c.wardStrokes.length],
          backgroundColor: c.wardFills[(ward - 1) % c.wardFills.length],
        }}
      >
        <T heading size={18} style={{ color: colors.ink }}>
          {ward}
        </T>
      </View>
      <View style={{ flex: 1 }}>
        <T heading size={16}>
          Ward {ward}
        </T>
        <T muted size={12}>
          City Council ward · {segments} segments · {ranked} ranked
        </T>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`See Ward ${ward} rankings`}
        onPress={onSeeRankings}
        style={{
          minHeight: 44,
          justifyContent: "center",
          paddingHorizontal: 4,
        }}
      >
        <T size={13} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
          Rankings
        </T>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close ward details"
        onPress={onClose}
        style={{
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <X size={18} color={c.muted} />
      </Pressable>
    </View>
  );
}

function FilterPill({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onRemove}
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label} filter`}
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingLeft: 14,
        paddingRight: 10,
        borderRadius: 999,
        backgroundColor: c.primary,
        boxShadow: c.floatShadow,
      }}
    >
      <T size={12} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
        {label}
      </T>
      <X size={14} color={c.onPrimary} />
    </Pressable>
  );
}

function Metric({
  value,
  label,
  chip,
  tag = false,
}: {
  value: string;
  label: string;
  /** Show the value as a V/C chip. */
  chip?: number;
  /** Add the "Over capacity" tag. */
  tag?: boolean;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.dataSurface,
        borderRadius: 18,
        padding: 12,
        gap: 4,
      }}
    >
      {chip !== undefined ? (
        <VcChip value={chip} size={18} />
      ) : (
        <T
          size={22}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontFamily: fonts.number }}
        >
          {value}
        </T>
      )}
      <T muted size={11}>
        {label}
      </T>
      {tag && <OverCapacityTag />}
    </View>
  );
}

/**
 * The map screen fits the screen exactly and never moves: the zoomed map's
 * drawing is clipped to it (it used to make the screen a few pixels taller),
 * and on the web a drag that starts on the search bar or a map button can't
 * pan the page behind and push the top buttons out of view. Lists inside
 * (search results, panels) are their own scrollers, so they still scroll;
 * taps work as before, and the map handles its own pinch and drag.
 */
const screenLock = {
  overflow: "hidden" as const,
  ...(Platform.OS === "web" && ({ touchAction: "none" } as object)),
};
