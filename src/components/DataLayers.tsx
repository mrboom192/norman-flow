import { displayRoad } from "../analysis/roads";
import {
  ArrowDownUp,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GripVertical,
  MapPin,
  Upload,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  PanResponder,
  Platform,
  Pressable,
  View,
  type ViewStyle,
} from "react-native";
import { RangeSlider } from "./RangeSlider";
import { topSegmentMarkers, visibleCrashPoints } from "../analysis/crashMap";
import {
  isRankLayer,
  layerHasWidth,
  layerStyleRange,
  type MapLayer,
  mapLayerInfo,
  moveMapLayer,
  setLayerVisible,
  defaultLayerStyle,
  hasWardOverride,
  wardIds,
  wardStyle,
  wardStyleRange,
  type WardStyle,
} from "../analysis/mapLayers";
import { rankedRows } from "../analysis/mapViews";
import type { SegmentResult } from "../analysis/types";
import { fileDisplayName } from "../services/displayNames";
import { setAccountPrefs } from "../services/cloud/prefs";
import { useFlow, useIsAdmin, visibleGeometry } from "../store/useFlow";
import { TourSpot } from "./TourSpot";
import type { TourTargetId } from "./tourTargets";
import { fonts, format, useTheme } from "../theme";
import { LayerThumb } from "./MapThumbs";
import { openRoad } from "../services/roadLinks";
import { FileBadge, Row, T, Toggle } from "./ui";

const reorderRow = 60;
type Drag = { index: number; offset: number; target: number };

/**
 * The map's Data layers page. Each layer card has a show/hide toggle and
 * opens to its options: opacity, line thickness, and the ward focus or
 * hotspot settings. Reorder switches to a compact list with up/down buttons
 * and drag handles; cards at the top draw in front.
 */
export function DataLayers({
  desktop,
  segments,
  onSelect,
  onAddFiles,
  onDragging,
}: {
  desktop: boolean;
  /** Roads matching the map's search and filters (defaults to all visible roads). */
  segments?: SegmentResult[];
  onSelect: (id: string) => void;
  onAddFiles: () => void;
  /** Lets the page lock its scrolling while a layer is being dragged. */
  onDragging?: (dragging: boolean) => void;
}) {
  const c = useTheme();
  const admin = useIsAdmin();
  const order = useFlow((s) => s.mapLayerOrder);
  const visible = useFlow((s) => s.mapLayersVisible);
  const scopeWard = useFlow((s) => s.mapScopeWard);
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const set = useFlow((s) => s.set);
  const [reordering, setReordering] = useState(false);
  const [open, setOpen] = useState<Partial<Record<MapLayer, boolean>>>({});
  // A chatbot "Open Data layers" button: scroll to that card and outline it
  // for a few seconds (e.g. Ward boundaries, with its Ward names switch).
  const focus = useFlow((s) => s.layersFocus);
  const cards = useRef<Partial<Record<MapLayer, unknown>>>({});
  useEffect(() => {
    if (!focus) return;
    // Twice: once the page or panel has opened, and again in case its
    // content was still loading.
    const frame = setTimeout(() => scrollToCard(cards.current[focus]), 350);
    const again = setTimeout(() => scrollToCard(cards.current[focus]), 1000);
    const done = setTimeout(
      () => useFlow.setState({ layersFocus: undefined }),
      4000,
    );
    return () => {
      clearTimeout(frame);
      clearTimeout(again);
      clearTimeout(done);
    };
  }, [focus]);
  const roads = useMemo(() => {
    if (segments) return segments;
    const ids = new Set(visibleGeometry(files).segments.map((s) => s.id));
    return results?.segments.filter((s) => ids.has(s.id)) ?? [];
  }, [segments, files, results]);
  const rankLayer = order.find((l) => visible[l] && isRankLayer(l));

  const status = (layer: MapLayer) =>
    layer === "wards" && scopeWard !== undefined
      ? `Ward ${scopeWard} in focus`
      : undefined;

  return (
    <TourSpot id="layers-panel" style={{ gap: 14 }}>
      <Row style={{ gap: 12, alignItems: "flex-start" }}>
        <T muted size={13} style={{ flex: 1 }}>
          {reordering
            ? "Layers at the top draw in front. Use the arrows, or drag a handle."
            : "Choose the data layers to show on the map. Open a layer for its options."}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: reordering }}
          accessibilityLabel={reordering ? "Done reordering" : "Reorder layers"}
          onPress={() => setReordering(!reordering)}
          style={({ pressed }) => ({
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 14,
            borderRadius: 999,
            backgroundColor: reordering ? c.primary : c.dataSurface,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          {!reordering && <ArrowDownUp size={15} color={c.ink} />}
          <T
            size={13}
            style={{
              fontFamily: fonts.bold,
              color: reordering ? c.onPrimary : c.ink,
            }}
          >
            {reordering ? "Done" : "Reorder"}
          </T>
        </Pressable>
      </Row>
      {reordering ? (
        <ReorderList
          order={order}
          visible={visible}
          onChange={(mapLayerOrder) => set({ mapLayerOrder })}
          onDragging={onDragging}
        />
      ) : (
        // Phones: one full-width white list, edge to edge, with dividers;
        // desktop (the side panel): separate rounded cards.
        <View
          style={
            desktop
              ? { gap: 10 }
              : {
                  marginHorizontal: -16,
                  backgroundColor: c.surface,
                  borderTopWidth: 1,
                  borderBottomWidth: 1,
                  borderColor: c.divider,
                }
          }
        >
          {order.map((layer, index) => {
            const on = visible[layer];
            const info = mapLayerInfo[layer];
            const expanded = Boolean(open[layer]);
            const note = status(layer);
            return (
              <TourSpot key={layer} id={`layer-${layer}` as TourTargetId}>
              <View
                testID={`layer-card-${layer}`}
                ref={(node) => {
                  cards.current[layer] = node;
                }}
                style={[
                  desktop
                    ? {
                        borderRadius: 20,
                        borderWidth: 1,
                        borderColor: c.divider,
                        backgroundColor: c.surface,
                        overflow: "hidden",
                      }
                    : {
                        borderTopWidth: index ? 1 : 0,
                        borderColor: c.divider,
                        backgroundColor: c.surface,
                      },
                  focus === layer && {
                    outlineWidth: 2,
                    outlineStyle: "solid",
                    outlineColor: c.primaryOutline,
                    outlineOffset: -2,
                  },
                ]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    padding: 12,
                    paddingHorizontal: desktop ? 12 : 16,
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    accessibilityLabel={`${info.label} options`}
                    onPress={() => setOpen({ ...open, [layer]: !expanded })}
                    style={({ pressed }) => ({
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <View style={{ opacity: on ? 1 : 0.55 }}>
                      <LayerThumb layer={layer} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Row style={{ justifyContent: "flex-start", gap: 4 }}>
                        <T size={14} style={{ fontFamily: fonts.bold }}>
                          {info.label}
                        </T>
                        <ChevronDown
                          size={15}
                          color={c.muted}
                          style={{
                            transform: [
                              { rotate: expanded ? "180deg" : "0deg" },
                            ],
                          }}
                        />
                      </Row>
                      <T muted size={12}>
                        {info.description}
                      </T>
                      {!!note && (
                        <T
                          size={11}
                          style={{
                            fontFamily: fonts.bold,
                            color: c.primaryText,
                          }}
                        >
                          {note}
                        </T>
                      )}
                    </View>
                  </Pressable>
                  <Toggle
                    accessibilityLabel={`Show ${info.label}`}
                    value={on}
                    onValueChange={(next) =>
                      set({
                        mapLayersVisible: setLayerVisible(visible, layer, next),
                      })
                    }
                  />
                </View>
                {layer === "wards" && <WardDisplay />}
                {expanded && (
                  <LayerSettings>
                    {!on && (
                      <T muted size={11}>
                        This layer is hidden. Turn it on to see these settings
                        on the map.
                      </T>
                    )}
                    {layer === "wards" ? (
                      <WardStyleControls />
                    ) : (
                      <StyleSliders layer={layer} />
                    )}
                    {layer === "wards" && (
                      <WardFocus
                        segments={roads}
                        rankLayer={rankLayer}
                        onSelect={onSelect}
                      />
                    )}
                    {layer === "hotspots" && (
                      <HotspotSettings onSelect={onSelect} />
                    )}
                  </LayerSettings>
                )}
              </View>
              </TourSpot>
            );
          })}
        </View>
      )}
      {/* The source files and Add data are for City admins. */}
      {!reordering && admin && <SourceFiles onAddFiles={onAddFiles} />}
    </TourSpot>
  );
}

/** Compact rows for changing the draw order. */
function ReorderList({
  order,
  visible,
  onChange,
  onDragging,
}: {
  order: MapLayer[];
  visible: Record<MapLayer, boolean>;
  onChange: (order: MapLayer[]) => void;
  onDragging?: (dragging: boolean) => void;
}) {
  const c = useTheme();
  const [drag, setDrag] = useState<Drag | null>(null);
  const responders = useMemo(
    () =>
      order.map((_, index) => {
        const position = (dy: number): Drag => {
          const offset = Math.max(
            -index * reorderRow,
            Math.min((order.length - 1 - index) * reorderRow, dy),
          );
          return {
            index,
            offset,
            target: index + Math.round(offset / reorderRow),
          };
        };
        const end = () => {
          setDrag(null);
          onDragging?.(false);
        };
        return PanResponder.create({
          // Claim the touch before a parent scroll view can.
          onStartShouldSetPanResponderCapture: () => true,
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponderCapture: () => true,
          onPanResponderGrant: () => {
            onDragging?.(true);
            setDrag(position(0));
          },
          onPanResponderMove: (_, { dy }) => setDrag(position(dy)),
          onPanResponderRelease: (_, { dy }) => {
            end();
            const next = moveMapLayer(order, index, position(dy).target);
            if (next !== order) onChange(next);
          },
          onPanResponderTerminate: end,
          onPanResponderTerminationRequest: () => false,
        }).panHandlers;
      }),
    [order, onChange, onDragging],
  );
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: c.divider,
        borderRadius: 20,
        backgroundColor: c.surface,
        overflow: "hidden",
        // Dragging with a mouse shouldn't select the layer names.
        userSelect: "none",
      }}
    >
      {order.map((layer, index) => {
        const label = mapLayerInfo[layer].label;
        const lifted = drag?.index === index;
        let offset = 0;
        if (drag) {
          if (lifted) offset = drag.offset;
          else if (index > drag.index && index <= drag.target)
            offset = -reorderRow;
          else if (index < drag.index && index >= drag.target)
            offset = reorderRow;
        }
        return (
          <View
            key={layer}
            style={{
              height: reorderRow,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              paddingLeft: 12,
              borderTopWidth: index && !lifted ? 1 : 0,
              borderColor: c.divider,
              borderRadius: lifted ? 16 : 0,
              backgroundColor: lifted ? c.primaryTint : c.surface,
              boxShadow: lifted ? c.floatShadow : undefined,
              zIndex: lifted ? 2 : 0,
              transform: [{ translateY: offset }],
            }}
          >
            <View style={{ opacity: visible[layer] ? 1 : 0.5 }}>
              <LayerThumb layer={layer} size={36} />
            </View>
            <T
              size={14}

              style={{
                flex: 1,
                fontFamily: fonts.bold,
                color: visible[layer] ? c.ink : c.muted,
              }}
            >
              {label}
            </T>
            {[-1, 1].map((step) => {
              const target = index + step;
              const disabled = target < 0 || target >= order.length;
              const Icon = step === -1 ? ChevronUp : ChevronDown;
              return (
                <Pressable
                  key={step}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${label} ${step === -1 ? "up" : "down"}`}
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => onChange(moveMapLayer(order, index, target))}
                  style={({ pressed }) => ({
                    width: 40,
                    height: 44,
                    borderRadius: 12,
                    opacity: disabled ? 0.25 : pressed ? 0.6 : 1,
                    alignItems: "center",
                    justifyContent: "center",
                  })}
                >
                  <Icon size={19} color={c.ink} />
                </Pressable>
              );
            })}
            <View
              {...responders[index]}
              testID={`drag-layer-${layer}`}
              accessibilityLabel={`Drag ${label}`}
              style={[
                {
                  width: 44,
                  height: reorderRow,
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "grab",
                } as ViewStyle,
                // Keep the browser from scrolling the page from the handle.
                Platform.OS === "web"
                  ? ({ touchAction: "none" } as ViewStyle)
                  : null,
              ]}
            >
              <GripVertical size={18} color={c.muted} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Ward colors: opacity (0% turns the color off; the boundary stays) and
 * border thickness for all wards, or for one ward, which then overrides the
 * all-wards setting ("Custom"). Saved on the device and in the account.
 */
function WardStyleControls() {
  const c = useTheme();
  const all = useFlow((s) => s.mapLayerStyles.wards);
  const overrides = useFlow((s) => s.wardOverrides);
  const [target, setTarget] = useState<number | "all">("all");
  const look = target === "all" ? all : wardStyle(all, overrides, target);
  const custom = target !== "all" && hasWardOverride(overrides, target);
  const anyCustom = wardIds.some((w) => hasWardOverride(overrides, w));
  const save = (patch: Partial<WardStyle>) =>
    void (target === "all"
      ? setAccountPrefs({ wardAll: { ...all, ...patch } })
      : setAccountPrefs({
          wardOverrides: {
            ...overrides,
            [target]: { ...overrides[target], ...patch },
          },
        }));
  const resetWard = () => {
    if (target === "all") return;
    const next = { ...overrides };
    delete next[target];
    void setAccountPrefs({ wardOverrides: next });
  };
  const resetAll = () =>
    void setAccountPrefs({ wardAll: defaultLayerStyle, wardOverrides: {} });
  const isDefault =
    !anyCustom &&
    all.opacity === defaultLayerStyle.opacity &&
    all.width === defaultLayerStyle.width;
  return (
    <>
      <View style={{ gap: 8 }}>
        <T size={13} style={{ fontFamily: fonts.bold }}>
          Apply to
        </T>
        <Pills
          label="Apply ward settings to"
          options={[
            { label: "All wards", value: "all" as number | "all" },
            ...wardIds.map((w) => ({
              label: `Ward ${w}`,
              value: w as number | "all",
              tag: hasWardOverride(overrides, w) ? "Custom" : undefined,
            })),
          ]}
          value={target}
          onChange={setTarget}
        />
        <T muted size={11}>
          {target === "all"
            ? "Every ward without its own settings."
            : `Only Ward ${target}. Its settings override All wards.`}
        </T>
      </View>
      <LabeledSlider
        label="Opacity"
        value={look.opacity}
        display={
          look.opacity === 0
            ? "0% (color off)"
            : `${Math.round(look.opacity * 100)}%`
        }
        {...wardStyleRange.opacity}
        onChange={(opacity) => save({ opacity })}
      />
      <LabeledSlider
        label="Border thickness"
        value={look.width}
        display={`${look.width.toFixed(2).replace(/\.?0+$/, "")}×`}
        {...wardStyleRange.width}
        onChange={(width) => save({ width })}
      />
      <Row style={{ justifyContent: "flex-start", gap: 16 }}>
        {custom && (
          <Pressable
            accessibilityRole="button"
            onPress={resetWard}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <T
              size={13}
              style={{ fontFamily: fonts.bold, color: c.primaryText }}
            >
              Reset this ward
            </T>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={isDefault}
          onPress={resetAll}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: 16,
            borderRadius: 999,
            justifyContent: "center",
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface,
            opacity: isDefault ? 0.5 : pressed ? 0.7 : 1,
          })}
        >
          <T size={13} style={{ fontFamily: fonts.bold }}>
            Reset all
          </T>
        </Pressable>
      </Row>
    </>
  );
}

/** A ranked road in a ward's top 5: name and ends, then V/C and crashes. */
function TopRoad({
  row,
  onPress,
}: {
  row: SegmentResult & { rank: number };
  onPress: () => void;
}) {
  const c = useTheme();
  const ends =
    row.from && row.to
      ? `${displayRoad(row.from)} → ${displayRoad(row.to)}`
      : `Segment ${row.index} of ${row.of}`;
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 6,
        borderTopWidth: 1,
        borderColor: c.divider,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <T size={12} style={{ fontFamily: fonts.bold, width: 24 }}>
        #{row.rank}
      </T>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={13} style={{ fontFamily: fonts.bold }}>
          {displayRoad(row.road)} · {ends}
        </T>
        <T muted size={12}>
          V/C {row.vc?.toFixed(2) ?? "N/A"} ·{" "}
          {row.collisions == null
            ? "N/A"
            : row.collisions.toLocaleString("en-US")}{" "}
          crashes
        </T>
      </View>
      <ChevronRight size={16} color={c.muted} />
    </Pressable>
  );
}

/** Opacity and (for line layers) thickness. */
function StyleSliders({ layer }: { layer: MapLayer }) {
  const styles = useFlow((s) => s.mapLayerStyles);
  const set = useFlow((s) => s.set);
  const look = styles[layer];
  const update = (patch: Partial<typeof look>) =>
    set({ mapLayerStyles: { ...styles, [layer]: { ...look, ...patch } } });
  return (
    <>
      <LabeledSlider
        label="Opacity"
        value={look.opacity}
        display={`${Math.round(look.opacity * 100)}%`}
        {...layerStyleRange.opacity}
        onChange={(opacity) => update({ opacity })}
      />
      {layerHasWidth(layer) && (
        <LabeledSlider
          label={layer === "wards" ? "Border thickness" : "Line thickness"}
          value={look.width}
          display={`${look.width.toFixed(2).replace(/\.?0+$/, "")}×`}
          {...layerStyleRange.width}
          onChange={(width) => update({ width })}
        />
      )}
    </>
  );
}

export function LabeledSlider({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <View>
      <Row>
        <T size={13} style={{ fontFamily: fonts.bold }}>
          {label}
        </T>
        <T muted size={12}>
          {display}
        </T>
      </Row>
      <RangeSlider
        label={label}
        value={value}
        valueText={display}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
      />
    </View>
  );
}

function LayerSettings({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View
      style={{
        gap: 16,
        marginHorizontal: 12,
        marginBottom: 12,
        padding: 16,
        borderRadius: 14,
        backgroundColor: c.dataSurface,
      }}
    >
      {children}
    </View>
  );
}

/**
 * Ward names and Ward colors: their own rows on the Ward boundaries card,
 * always visible (no need to open the card). Names turns only the “Ward 1”
 * to “Ward 8” labels on or off; Colors turns only the shading on or off. The
 * boundaries, roads and filters stay. Saved on the device, and in the
 * account when signed in.
 */
function WardDisplay() {
  const c = useTheme();
  const names = useFlow((s) => s.mapWardNames);
  const fills = useFlow((s) => s.mapWardFills);
  const row = (
    label: string,
    hint: string,
    value: boolean,
    onChange: (next: boolean) => void,
  ) => (
    <Row
      style={{
        minHeight: 52,
        paddingHorizontal: 12,
        borderTopWidth: 1,
        borderColor: c.divider,
      }}
    >
      <View style={{ flex: 1, paddingVertical: 6 }}>
        <T size={13} style={{ fontFamily: fonts.bold }}>
          {label}
        </T>
        <T muted size={11}>
          {hint}
        </T>
      </View>
      <Toggle
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
      />
    </Row>
  );
  return (
    <View testID="ward-display">
      {row(
        "Ward names",
        "Show “Ward 1” to “Ward 8” on the map.",
        names,
        (mapWardNames) => void setAccountPrefs({ mapWardNames }),
      )}
      {row(
        "Ward colors",
        "Shade each ward. Boundaries stay either way.",
        fills,
        (mapWardFills) => void setAccountPrefs({ mapWardFills }),
      )}
    </View>
  );
}

function WardFocus({
  segments,
  rankLayer,
  onSelect,
}: {
  segments: SegmentResult[];
  rankLayer?: MapLayer;
  onSelect: (id: string) => void;
}) {
  const results = useFlow((s) => s.results);
  const scopeWard = useFlow((s) => s.mapScopeWard);
  const set = useFlow((s) => s.set);
  const onScopeWard = (mapScopeWard?: number) => set({ mapScopeWard });
  const rows = useMemo(() => {
    if (scopeWard === undefined || !rankLayer || !isRankLayer(rankLayer))
      return [];
    const visible = new Set(segments.map((s) => s.id));
    return rankedRows(results, rankLayer, scopeWard)
      .filter((r) => visible.has(r.id))
      .slice(0, 5);
  }, [scopeWard, rankLayer, results, segments]);
  return (
    <>
      <View style={{ gap: 2 }}>
        <T size={13} style={{ fontFamily: fonts.bold }}>
          Ward focus
        </T>
        <T muted size={11}>
          A focused ward zooms in, fades the others and ranks roads within it.
        </T>
      </View>
      <Pills
        label="Ward focus"
        // Wards first; all wards together last, for reference.
        options={[
          ...[1, 2, 3, 4, 5, 6, 7, 8].map((w) => ({
            label: `Ward ${w}`,
            value: w as number | undefined,
          })),
          { label: "All wards (for reference)", value: undefined },
        ]}
        value={scopeWard}
        onChange={onScopeWard}
      />
      {scopeWard !== undefined && rankLayer && (
        <View>
          <T size={12} style={{ fontFamily: fonts.bold, marginBottom: 2 }}>
            Top 5 in Ward {scopeWard} · {mapLayerInfo[rankLayer].label}
          </T>
          {rows.length ? (
            rows.map((r) => (
              <TopRoad key={r.id} row={r} onPress={() => openRoad(r.id)} />
            ))
          ) : (
            <T muted size={11}>
              No ranked segments in this ward match the current filters.
            </T>
          )}
        </View>
      )}
    </>
  );
}

function HotspotSettings({ onSelect }: { onSelect: (id: string) => void }) {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const results = useFlow((s) => s.results);
  const dots = useFlow((s) => s.crashPointsVisible);
  const crashYear = useFlow((s) => s.mapCrashYear);
  const set = useFlow((s) => s.set);
  const onCrashYear = (mapCrashYear?: number) => set({ mapCrashYear });
  const hotspotYears = useMemo(
    () =>
      [
        ...new Set(
          visibleCrashPoints(files)
            .map((p) => p.year)
            .filter((y) => y > 0),
        ),
      ].sort((a, b) => a - b),
    [files],
  );
  const [showTopTen, setShowTopTen] = useState(false);
  const topTen = useMemo(
    () => topSegmentMarkers(files, results?.segments ?? []),
    [files, results],
  );
  return (
    <>
      <Pills
        label="Crash year"
        options={[
          { label: "All years", value: undefined },
          ...hotspotYears.map((y) => ({ label: String(y), value: y })),
        ]}
        value={crashYear}
        onChange={onCrashYear}
      />
      <Row style={{ minHeight: 44, gap: 10 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: dots ? c.crashMarker : c.surface,
          }}
        >
          <MapPin size={16} color={dots ? c.white : c.muted} />
        </View>
        <View style={{ flex: 1 }}>
          <T size={13} style={{ fontFamily: fonts.bold }}>
            Crash locations
          </T>
          <T muted size={11}>
            Dots and count badges · zoom in to separate
          </T>
        </View>
        <Toggle
          accessibilityLabel="Show crash locations"
          value={dots}
          onValueChange={(crashPointsVisible) => set({ crashPointsVisible })}
        />
      </Row>
      {topTen.length > 0 && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showTopTen }}
            onPress={() => setShowTopTen(!showTopTen)}
            style={{
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <T size={13} style={{ fontFamily: fonts.bold }}>
              Top 10 crash segments (numbered markers)
            </T>
            <ChevronDown
              size={16}
              color={c.muted}
              style={{
                transform: [{ rotate: showTopTen ? "180deg" : "0deg" }],
              }}
            />
          </Pressable>
          {showTopTen &&
            topTen.map((m) => (
              <ListLine
                key={m.id}
                onPress={() => onSelect(m.id)}
                text={`${m.rank} ${displayRoad(m.road)}: ${m.from && m.to ? `${displayRoad(m.from)} to ${displayRoad(m.to)}` : m.id} · ${format(m.collisions)} crashes`}
              />
            ))}
        </>
      )}
    </>
  );
}

function SourceFiles({ onAddFiles }: { onAddFiles: () => void }) {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const set = useFlow((s) => s.set);
  return (
    <View style={{ gap: 10 }}>
      <T heading size={17}>
        Source files
      </T>
      <T muted size={12}>
        Hide a file to take its roads, wards or crashes off the map. Rankings
        don’t change.
      </T>
      {files.length ? (
        <View>
          {files.map((f, i) => (
            <Row
              key={`${f.source ?? "uploaded"}:${f.name}`}
              style={{
                minHeight: 64,
                gap: 12,
                borderTopWidth: i ? 1 : 0,
                borderColor: c.divider,
              }}
            >
              <FileBadge label={f.type} />
              <View style={{ flex: 1 }}>
                <T size={13} style={{ fontFamily: fonts.bold }}>
                  {fileDisplayName(f)}
                </T>
                <T muted size={11}>
                  {f.summary}
                </T>
              </View>
              <Toggle
                accessibilityLabel={`Show ${fileDisplayName(f)} source file`}
                value={f.visible}
                onValueChange={(visible) =>
                  set({
                    files: files.map((x) => (x === f ? { ...x, visible } : x)),
                  })
                }
              />
            </Row>
          ))}
        </View>
      ) : (
        <T muted>No files loaded yet.</T>
      )}
      <Pressable
        onPress={onAddFiles}
        accessibilityRole="button"
        accessibilityLabel="Add new data"
        style={({ pressed }) => ({
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          borderRadius: 999,
          borderWidth: 1.5,
          borderStyle: "dashed",
          borderColor: c.border,
          backgroundColor: c.dataSurface,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Upload size={18} color={c.ink} />
        <T size={14} style={{ fontFamily: fonts.bold }}>
          Add data files
        </T>
      </Pressable>
    </View>
  );
}

export function Pills<V>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { label: string; value: V; tag?: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  const c = useTheme();
  // Wraps onto as many rows as it needs (no sideways scrolling).
  return (
    <View
      accessibilityLabel={label}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.label}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            aria-pressed={active}
            onPress={() => onChange(o.value)}
            style={{
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: 999,
              justifyContent: "center",
              backgroundColor: active ? c.primary : c.surface,
              borderWidth: 1,
              borderColor: active ? c.primaryOutline : c.border,
            }}
          >
            <T
              size={12}
              style={{
                fontFamily: fonts.bold,
                color: active ? c.onPrimary : c.ink,
              }}
            >
              {o.label}
              {o.tag ? ` · ${o.tag}` : ""}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

function ListLine({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <T size={12}>{text}</T>
    </Pressable>
  );
}

/**
 * Scrolls the nearest scrolling list (the Data layers page or panel) so the
 * card sits in the middle. Only that list moves: scrollIntoView would also
 * nudge the map's overflow-hidden containers. Web only (DOM nodes).
 */
function scrollToCard(node: unknown) {
  if (typeof HTMLElement === "undefined" || !(node instanceof HTMLElement))
    return;
  let box = node.parentElement;
  while (box) {
    const { overflowY } = getComputedStyle(box);
    if (/auto|scroll/.test(overflowY) && box.scrollHeight > box.clientHeight)
      break;
    box = box.parentElement;
  }
  if (!box) return;
  const top =
    node.getBoundingClientRect().top -
    box.getBoundingClientRect().top +
    box.scrollTop -
    (box.clientHeight - node.offsetHeight) / 2;
  box.scrollTop = Math.max(0, top);
}
