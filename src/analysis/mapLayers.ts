// Map data layers: what each one is, its default order and visibility.
// Pure TypeScript: no React Native imports.
import type { RankKind } from "./types";

export const mapLayerInfo = {
  hotspots: {
    label: "Crash hotspots",
    description: "Crash density, with the top 10 crash segments numbered.",
  },
  combined: {
    label: "Combined ranking",
    description: "Ranked roads by V/C rank plus collision rank.",
  },
  vc: {
    label: "V/C ratio",
    description: "Ranked roads by traffic volume over capacity.",
  },
  collisions: {
    label: "Collisions",
    description: "Ranked roads by crash count.",
  },
  changes: {
    label: "Road changes",
    description:
      "Segments whose road type was changed (construction or lane changes), yours and official ones.",
  },
  gaps: {
    label: "Data gaps",
    description:
      "Segments that can’t be ranked: no traffic count yet, or a collector road (City rule).",
  },
  segments: {
    label: "Road segments",
    description: "Every study road, colored by length.",
  },
  wards: {
    label: "Ward boundaries",
    description: "City Council wards, with a ward focus option.",
  },
} as const;

export type MapLayer = keyof typeof mapLayerInfo;
export type BasemapType = "map" | "satellite";

/** Layer names only, kept for older callers. */
export const mapLayerLabels = Object.fromEntries(
  Object.entries(mapLayerInfo).map(([key, { label }]) => [key, label]),
) as Record<MapLayer, string>;

// The Data layers page reads front to back. Renderers draw in the reverse order.
// Road changes draws in front so a changed road shows over the ranking colors.
export const defaultMapLayerOrder: readonly MapLayer[] = [
  "changes",
  "hotspots",
  "combined",
  "vc",
  "collisions",
  "gaps",
  "segments",
  "wards",
];

/** Default map: Combined ranking and Ward boundaries on; the rest off. */
export const defaultMapLayersVisible: Readonly<Record<MapLayer, boolean>> = {
  hotspots: false,
  combined: true,
  vc: false,
  collisions: false,
  // Only draws when a road has a change.
  changes: true,
  gaps: false,
  segments: false,
  wards: true,
};

export const rankLayers: readonly (MapLayer & RankKind)[] = [
  "combined",
  "vc",
  "collisions",
];
export const isRankLayer = (layer: MapLayer): layer is MapLayer & RankKind =>
  (rankLayers as readonly MapLayer[]).includes(layer);

const isLayer = (value: unknown): value is MapLayer =>
  typeof value === "string" && value in mapLayerInfo;

/**
 * A saved order with unknown entries dropped and any missing layers added at
 * their default position, so orders saved before a layer existed still work.
 */
export function normalizeLayerOrder(saved: unknown): MapLayer[] {
  const order = Array.isArray(saved) ? [...new Set(saved.filter(isLayer))] : [];
  defaultMapLayerOrder.forEach((layer, index) => {
    if (!order.includes(layer))
      order.splice(Math.min(index, order.length), 0, layer);
  });
  return order;
}

export function normalizeLayersVisible(
  saved: unknown,
): Record<MapLayer, boolean> {
  const next = { ...defaultMapLayersVisible };
  if (saved && typeof saved === "object")
    for (const [key, value] of Object.entries(saved))
      if (isLayer(key) && typeof value === "boolean") next[key] = value;
  // Ranking layers are pick-one: a saved choice wins over the default; if
  // several were saved on, the first one stays.
  const savedOn =
    saved && typeof saved === "object"
      ? rankLayers.filter(
          (layer) => (saved as Record<string, unknown>)[layer] === true,
        )
      : [];
  const on = savedOn.length ? savedOn : rankLayers.filter((l) => next[l]);
  for (const layer of rankLayers) next[layer] = layer === on[0];
  return next;
}

/**
 * Turns a layer on or off. The ranking layers (Combined, V/C ratio,
 * Collisions) are pick-one: turning one on turns the other two off.
 */
export function setLayerVisible(
  visible: Readonly<Record<MapLayer, boolean>>,
  layer: MapLayer,
  on: boolean,
): Record<MapLayer, boolean> {
  const next = { ...visible, [layer]: on };
  if (on && isRankLayer(layer))
    for (const other of rankLayers) if (other !== layer) next[other] = false;
  return next;
}

/** Visible layers, front to back. */
export function visibleLayers(
  order: readonly MapLayer[],
  visible: Readonly<Record<MapLayer, boolean>>,
) {
  return order.filter((layer) => visible[layer]);
}

export function moveMapLayer(order: MapLayer[], from: number, to: number) {
  const target = Math.max(0, Math.min(order.length - 1, to));
  if (target === from || !order[from]) return order;
  const next = [...order];
  next.splice(target, 0, next.splice(from, 1)[0]);
  return next;
}

/** Per-layer look: opacity 0.1–1 and a line thickness multiplier. */
export type LayerStyle = { opacity: number; width: number };
export const layerStyleRange = {
  opacity: { min: 0.1, max: 1, step: 0.05 },
  width: { min: 0.5, max: 3, step: 0.25 },
} as const;
export const defaultLayerStyle: LayerStyle = { opacity: 1, width: 1 };

/** Hotspots are a density surface, so they have no line thickness. */
export const layerHasWidth = (layer: MapLayer) => layer !== "hotspots";

const clamp = (value: unknown, { min, max }: { min: number; max: number }) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : undefined;

export function normalizeLayerStyles(
  saved: unknown,
): Record<MapLayer, LayerStyle> {
  const source = (saved && typeof saved === "object" ? saved : {}) as Record<
    string,
    Partial<LayerStyle> | undefined
  >;
  return Object.fromEntries(
    defaultMapLayerOrder.map((layer) => [
      layer,
      {
        // Wards: 0% turns every ward's color off (boundaries stay).
        opacity:
          clamp(
            source[layer]?.opacity,
            layer === "wards" ? { min: 0, max: 1 } : layerStyleRange.opacity,
          ) ??
          defaultLayerStyle.opacity,
        width:
          clamp(source[layer]?.width, layerStyleRange.width) ??
          defaultLayerStyle.width,
      },
    ]),
  ) as Record<MapLayer, LayerStyle>;
}

/**
 * Ward-name label size for a map zoom (1 = the whole city fits): hidden when
 * zoomed out past the city so labels don't cover roads, smaller at the
 * normal view, full size once zoomed in. 0 means hidden.
 */
export function wardLabelScale(zoom: number) {
  if (!Number.isFinite(zoom) || zoom < 0.8) return 0;
  if (zoom < 1.5) return 0.85;
  return 1;
}

/**
 * Ward look: fill opacity (0 = color off, the boundary stays) and border
 * thickness. The all-wards setting is the Ward boundaries layer style; a
 * ward can override either value, and its own setting wins.
 */
export type WardStyle = { opacity: number; width: number };
export type WardOverrides = Partial<Record<number, Partial<WardStyle>>>;
export const wardStyleRange = {
  opacity: { min: 0, max: 1, step: 0.05 },
  width: layerStyleRange.width,
} as const;
export const wardIds = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** The look one ward is drawn with. */
export function wardStyle(
  all: LayerStyle,
  overrides: WardOverrides,
  ward: number,
): WardStyle {
  const own = overrides[ward] ?? {};
  return {
    opacity: own.opacity ?? all.opacity,
    width: own.width ?? all.width,
  };
}

/** True when a ward has its own opacity or border thickness. */
export const hasWardOverride = (overrides: WardOverrides, ward: number) =>
  overrides[ward]?.opacity !== undefined || overrides[ward]?.width !== undefined;

/** Saved per-ward settings, with unknown wards and bad values dropped. */
export function normalizeWardOverrides(saved: unknown): WardOverrides {
  const out: WardOverrides = {};
  if (!saved || typeof saved !== "object") return out;
  for (const [key, value] of Object.entries(saved)) {
    const ward = Number(key);
    if (!wardIds.includes(ward as (typeof wardIds)[number])) continue;
    if (!value || typeof value !== "object") continue;
    const v = value as Partial<WardStyle>;
    const opacity = clamp(v.opacity, wardStyleRange.opacity);
    const width = clamp(v.width, wardStyleRange.width);
    if (opacity === undefined && width === undefined) continue;
    out[ward] = {
      ...(opacity !== undefined ? { opacity } : {}),
      ...(width !== undefined ? { width } : {}),
    };
  }
  return out;
}
