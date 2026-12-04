import type { CleaningRecord } from "../analysis/cleaning";
import type { CountRow, CrashRow } from "../analysis/rawMatch";
import { useMemo } from "react";
import { defaultWatchLine } from "../config/watchLine";
import type { SentReport } from "../services/feedback";
import {
  normalizeRecentAccounts,
  type RecentAccount,
} from "../services/cloud/recentAccounts";
import { recentReports, recentSends } from "../services/feedbackLimits";
import type { ActiveTour } from "../config/tours";
import {
  anyRankMoves,
  rankSnapshot,
  type RankSnapshot,
} from "../analysis/rankMoves";
import {
  type HomePin,
  normalizePins,
  normalizeRecent,
} from "../analysis/homePrefs";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import Storage from "./storage";
import { createFlowStorage } from "./persistence";
import { Aliases } from "../analysis/parse/columns";
import {
  emptyInputs,
  Inputs,
  Results,
  Settings,
  RawRow,
  CapacityPreset,
  RankKind,
} from "../analysis/types";
import { defaultSettings, runPipeline } from "../analysis/pipeline";
import { compareResults, type ChangeSummary } from "../analysis/whatChanged";
import { officialPresetId } from "../analysis/capacity";
import { reweight } from "../analysis/weighting";
import { cleanWeight } from "../analysis/rankings";
import { cleanChange, migrateLaneOverrides } from "../analysis/roadChanges";
import type { CapacityLevel, RoadChange } from "../analysis/types";
import { defaultPrimary, savedAppColor } from "../theme/palette";
import {
  type FontChoice,
  savedFontChoice,
  type TextSizeId,
  textSizes,
} from "../theme/vision";
import {
  cleanVersionName,
  newVersionId,
  type SavedVersion,
} from "../services/savedVersions";
import {
  type BasemapType,
  type LayerStyle,
  normalizeLayerStyles,
  normalizeWardOverrides,
  type WardOverrides,
  defaultMapLayerOrder,
  defaultMapLayersVisible,
  type MapLayer,
  normalizeLayerOrder,
  normalizeLayersVisible,
} from "../analysis/mapLayers";
export type DatasetFile = {
  /**
   * "base": bundled with the app. "official": the official version an admin
   * published (Finalize data), shared by everyone and layered on the bundled
   * files. "uploaded" (or none, for older files): this device's own uploads.
   */
  source?: "base" | "official" | "uploaded";
  /** On official files: the published version they came from. */
  official?: OfficialInfo;
  baseVersion?: string;
  /** When an uploaded file was imported (ISO date). */
  importedAt?: string;
  /** Parser version that produced `data` (see preparedParserVersion). */
  parserVersion?: number;
  /** Fiscal-year source retained from the retired analysis. */
  referenceOnly?: boolean;
  name: string;
  type: string;
  summary: string;
  data: Inputs;
  rawSheets?: Record<string, RawRow[]>;
  /**
   * A raw count or crash upload, kept only while its import is being
   * previewed. The import replaces it with the re-ranked results; its rows
   * are never saved.
   */
  raw?:
    | { kind: "counts"; rows: CountRow[]; year?: number; yearFrom?: string; sheet?: string }
    | { kind: "crashes"; rows: CrashRow[]; sheet?: string };
  /** Results made from a raw count upload: its year, and whether it counts toward the rankings. */
  countYear?: { year: number; use: "rankings" | "history"; volumes: Record<string, number> };
  /**
   * What a raw count or crash import cleaned, and the admin's choice for each
   * kind (Accept, or Keep original with the rows kept). Kept with saved
   * versions and published official data; the ranks already reflect it.
   */
  cleaning?: CleaningRecord & { fileName: string };
  visible: boolean;
};
/** A published official version, as the app knows it. */
export type OfficialInfo = {
  id: string;
  label: string;
  /** When it was published (ISO), or the bundled data's date for the original. */
  publishedAt: string;
  isOriginal?: boolean;
};

/** This device's own uploads (not the bundled or official data). */
export const isPersonalUpload = (f: DatasetFile) =>
  f.source !== "base" && f.source !== "official" && !f.referenceOnly;
/** The data everyone shares: the bundled files and the official version. */
export const isFoundation = (f: DatasetFile) =>
  f.source === "base" || f.source === "official";

export function visibleGeometry(files: DatasetFile[]) {
  function layer<K extends "segments" | "wards">(key: K): Inputs[K] {
    const overridden = files.some(
      (f) => f.source !== "base" && f.data[key].length,
    );
    return files
      .filter((f) => f.visible && !(overridden && f.source === "base"))
      .flatMap((f) => f.data[key] as unknown[]) as Inputs[K];
  }
  return { segments: layer("segments"), wards: layer("wards") };
}
export function combine(files: DatasetFile[]): Inputs {
  const all = emptyInputs();
  files = files.filter((f) => !f.referenceOnly);
  const uploads = files.filter((f) => f.source !== "base");
  const hasSegments = uploads.some((f) => f.data.segments.length);
  const hasWards = uploads.some((f) => f.data.wards.length);
  // Base records come first so uploaded collision IDs take precedence.
  [...files.filter((f) => f.source === "base"), ...uploads].forEach((f) => {
    for (const key of ["segments", "wards", "traffic", "collisions"] as const)
      if (!(
        f.source === "base" &&
        ((key === "segments" && hasSegments) || (key === "wards" && hasWards))
      ))
        for (const row of f.data[key]) (all[key] as unknown[]).push(row);
  });
  const activeSummaries = files.filter(
    (f) => f.data.summaries && (!hasSegments || f.source !== "base"),
  );
  const rows =
    [...activeSummaries].reverse().find((f) => f.source !== "base") ??
    activeSummaries[activeSummaries.length - 1];
  if (rows) all.summaries = rows.data.summaries;
  all.segments = [...new Map(all.segments.map((s) => [s.id, s])).values()];
  all.traffic = [
    ...new Map(
      all.traffic.map((t) => [
        `${t.source}:${t.id}:${t.year}:${t.road}:${t.point?.join(",")}`,
        t,
      ]),
    ).values(),
  ];
  const collisions = new Map<string, Inputs["collisions"][number]>();
  all.collisions.forEach((c) => {
    const old = collisions.get(c.id);
    collisions.set(
      c.id,
      old
        ? {
            ...old,
            ...c,
            raw: { ...old.raw, ...c.raw },
            related: { ...old.related, ...c.related },
          }
        : c,
    );
  });
  all.collisions = [...collisions.values()];
  const crashFiles = files.filter((f) => f.data.crashPoints);
  const activeCrashes =
    [...crashFiles].reverse().find((f) => f.source !== "base") ??
    crashFiles[crashFiles.length - 1];
  if (activeCrashes) all.crashPoints = activeCrashes.data.crashPoints;
  return all;
}
/**
 * True when the rankings on screen differ from the bundled FY26 rankings:
 * imported files that Restore would remove, or lane, capacity or preset
 * settings it would reset (the match distance isn't used by them).
 */
export function differsFromOriginal(state: {
  files: DatasetFile[];
  settings: Settings;
}) {
  // The official version everyone shares is the base, not an import.
  const imported = state.files.some(isPersonalUpload);
  // Key order and empty values don't count as changes.
  const sorted = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(sorted)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((k) => [k, sorted((value as Record<string, unknown>)[k])])
              .filter(([, v]) => v !== undefined),
          )
        : value;
  // Official road changes are everyone's base; the default level, weighting
  // and an empty list of changes aren't changes.
  const comparable = (s: Settings) =>
    JSON.stringify(
      sorted({
        ...s,
        matchDistance: 0,
        officialRoadChanges: undefined,
        capacityLevel: s.capacityLevel === "c" ? "c" : undefined,
        combinedWeight:
          cleanWeight(s.combinedWeight ?? 50) === 50 ? undefined : cleanWeight(s.combinedWeight),
        roadChanges: Object.keys(s.roadChanges ?? {}).length ? s.roadChanges : undefined,
        laneOverrides: Object.keys(s.laneOverrides ?? {}).length ? s.laneOverrides : undefined,
      }),
    );
  return imported || comparable(state.settings) !== comparable(defaultSettings);
}

type State = {
  hydrated: boolean;
  persistenceError: string | null;
  welcomeSeen: boolean;
  /** The ward last viewed on Rankings (1–8). Saved; synced to the account. */
  ward: number;
  /** Rankings' last list type and whether it was Citywide. Saved; synced. */
  rankKind: RankKind;
  rankCitywide: boolean;
  dark: boolean;
  /** Colorblind-friendly colors (Okabe-Ito palette) across the app. Saved. */
  colorblindMode: boolean;
  primary: string;
  /** Text size preset; null follows the phone's text size. Saved. */
  textSize: TextSizeId | null;
  /** Default, Easy-read (Atkinson Hyperlegible) or Dyslexia-friendly. Saved. */
  font: FontChoice;
  /** Heavier body text. Saved. */
  boldText: boolean;
  files: DatasetFile[];
  results: Results | null;
  previous: {
    files: DatasetFile[];
    results: Results | null;
    settings: Settings;
  } | null;
  settings: Settings;
  aliases: Aliases;
  /** User-created LOS E capacity presets (the official preset is built in). */
  capacityPresets: CapacityPreset[];
  selected: string | null;
  mapReset: number;
  crashPointsVisible: boolean;
  /** Data layers, front to back. */
  mapLayerOrder: MapLayer[];
  mapLayersVisible: Record<MapLayer, boolean>;
  /** Opacity and line thickness for each data layer. */
  mapLayerStyles: Record<MapLayer, LayerStyle>;
  /**
   * Per-ward opacity and border thickness that override the all-wards
   * setting (mapLayerStyles.wards). Saved, and in the account when signed in.
   */
  wardOverrides: WardOverrides;
  /** Ward focus from the ward layer; undefined is citywide. Not saved. */
  mapScopeWard: number | undefined;
  /**
   * A Data layers card to scroll to and outline once (a chatbot "Open Data
   * layers" button). Not saved.
   */
  layersFocus: MapLayer | undefined;
  /**
   * The V/C or collision explanation sheet (a tapped number), for one
   * segment or in general. `key` changes on every tap. Not saved.
   */
  explain: { kind: "vc" | "collisions"; id?: string; key: number } | null;
  /** The segment whose "Change road type" sheet is open. Not saved. */
  roadChangeFor: string | null;
  /** "Ward 1–8" names printed on the map (Data layers → Ward boundaries). Saved. */
  mapWardNames: boolean;
  /** Ward color shading on the map (boundaries stay). Saved; synced to the account. */
  mapWardFills: boolean;
  /** Hotspot layer year filter; undefined is all years. Not saved. */
  mapCrashYear: number | undefined;
  basemap: BasemapType;
  /** Street and place names over satellite imagery. */
  basemapLabels: boolean;
  tour: ActiveTour | null;
  /** The guest notice was closed this visit (it returns next visit). Not saved. */
  guestNoticeDismissed: boolean;
  /**
   * Every road's ranks before the last data change, for the ↑/↓ arrows on
   * ranking cards. Null when nothing moved. Saved until the next change.
   */
  rankMovesFrom: RankSnapshot | null;
  /** "Hide changes" on Rankings. Saved; cleared by the next data change. */
  hideRankMoves: boolean;
  /**
   * Rankings: show the status pills (Over capacity, Watch list, Room to
   * spare, No count yet). Saved; default on.
   */
  showStatusLabels: boolean;
  /** When this device last sent feedback (the last day only), for the spam limit. Saved. */
  feedbackLog: number[];
  /**
   * Reports this device sent in the last day, with a guest's edit key, so
   * they can be edited for 20 minutes. Saved on the device only.
   */
  sentReports: SentReport[];
  /**
   * Accounts used on this device (5 at most): name, username, masked email
   * and color only, never a password. Their sessions live in sessionVault.
   * Saved.
   */
  recentAccounts: RecentAccount[];
  /** Unread feedback in the admin inbox (admins only). Not saved. */
  inboxUnread: number;
  /** Home's "For you": pinned roads and wards (six at most). Saved; synced to the account. */
  homePins: HomePin[];
  /** Home's "For you": the last three road pages opened, newest first. Saved; synced. */
  recentViews: string[];
  /** "Show 'For you' on Home" (Settings) switched off. Saved; synced. */
  forYouHidden: boolean;
  /**
   * The last two road segments opened (road page, map card or an expanded
   * ranking card), most recent first, for "Compare with …". Not saved.
   */
  recentRoads: string[];
  /** Desktop: the left side menu is collapsed to an icon rail. Saved. */
  sidebarCollapsed: boolean;
  /** Desktop map: the right-hand Explore Norman panel is hidden. Saved. */
  mapPanelCollapsed: boolean;
  /** The device has an internet connection (see src/services/network.ts). Not saved. */
  online: boolean;
  /** When the "needs an internet connection" message was last shown. Not saved. */
  offlineNotice: number;
  /** Where a tour was closed mid-way, for Menu's Resume tour. Saved. */
  tourResume: ActiveTour | null;
  /** A tour paused from its card (Pause): the floating Resume pill. Not saved. */
  tourPaused: ActiveTour | null;
  /** Menu → Update data → Compare versions: the floating Compare button. Saved. */
  compareMode: boolean;
  /** The official version this device has (null: the bundled FY26 data, never synced). */
  officialVersion: OfficialInfo | null;
  /** "New official data published: …" (shown briefly; not saved). */
  officialToast: string | null;
  /** The version being viewed (an earlier one); null = the current data. Not saved. */
  compareView: { index: number; label: string } | null;
  /** The real (current) results while an earlier version is shown. Not saved. */
  compareStash: {
    results: Results | null;
    rankMovesFrom: RankSnapshot | null;
    hideRankMoves: boolean;
  } | null;
  /**
   * One-off request from the map's "See its rank": Rankings scrolls to and
   * highlights this segment in this ward. `key` changes on every request.
   */
  /**
   * Show one segment on Rankings: in a ward or citywide ("all"), in a given
   * ranking when it's in it; `brief` drops the outline after a few seconds.
   */
  rankFocus: {
    id: string;
    ward: number | "all";
    key: number;
    kind?: RankKind;
    brief?: boolean;
  } | null;
  /** Saved versions of the rankings on this device. Saved. */
  savedVersions: SavedVersion[];
  /** The saved version currently loaded, if any (cleared by imports and restore). */
  activeVersionId: string | null;
  /** Optional sign-in: true once Supabase is configured and reachable. Not saved. */
  cloudAvailable: boolean;
  /** The signed-in account, if any. Not saved (Supabase keeps the session). */
  /**
   * The signed-in account, if any. `username` is undefined until the profile
   * loads and null for accounts made with a sign-in link before usernames,
   * which are asked to pick one. Not saved (Supabase keeps the session).
   */
  cloudUser: {
    id: string;
    email: string;
    username?: string | null;
    /** Optional, private: only for the greeting and the initials. */
    firstName?: string | null;
    lastName?: string | null;
    /** "admin" for City admins (set only in the Supabase dashboard). */
    role?: "user" | "admin";
    /** An admin's own watch line (null: the default 0.80). Admins only. */
    watchLine?: number | null;
  } | null;
  /**
   * A sign-in message to show once: "browser" when a sign-in link opened in a
   * phone's browser instead of the installed app, "recovery" when a password
   * reset link opened (asks for the new password). Not saved.
   */
  cloudNotice: "browser" | "recovery" | null;
  /** "What changed" for the last import or loaded saved version. Saved. */
  lastChange: ChangeSummary | null;
  /** The import reports of the last import (for What changed's "See full report"). Saved. */
  lastImportReports: { id: string; fileName: string }[];
  /**
   * The last change to the data on screen, for the Rankings data chip:
   * "updated" (import, removal, saved version) or "restored". Saved.
   */
  dataEvent: { kind: "updated" | "restored"; at: string } | null;
  /** Shows the What changed sheet (right after an update, or from Menu). Not saved. */
  changeOpen: boolean;
  /** The account's saved versions (a cached copy, cleared on sign-out). Saved. */
  cloudVersions: SavedVersion[];
  /** Accounts already asked about copying this device's versions. Saved. */
  cloudCopyAsked: Record<string, boolean>;
  /** Collapsed sections by key ("menu.Data", "ranks.filters"…). Saved. */
  collapsed: Record<string, boolean>;
  /** The install instructions sheet is open. Not saved. */
  installOpen: boolean;
  set: (value: Partial<State>) => void;
  /** Rerun on these files; `label` names the update in "What changed". */
  commit: (files: DatasetFile[], label?: string) => void;
  rerun: (settings: Settings) => void;
  undo: () => void;
  /** Drop uploads and setting overrides, rerunning on the bundled official files. */
  restoreOfficial: () => void;
  /** Create or update a custom preset; reruns if it is the active one. */
  savePreset: (preset: CapacityPreset) => void;
  deletePreset: (id: string) => void;
  /** Rank with a preset's capacities ("official" returns to the official view). */
  applyPreset: (id: string) => void;
  /** Combined weighting (V/C %, official 50). Re-ranks Combined only, instantly. */
  setCombinedWeight: (weight: number) => void;
  /** LOS E (official) or LOS C (what-if); reruns. */
  setCapacityLevel: (level: CapacityLevel) => void;
  /** Save this person's road type change for a segment; reruns. */
  saveRoadChange: (id: string, change: RoadChange) => void;
  /** Undo this person's change on a segment ("all" undoes every one). */
  undoRoadChange: (id: string | "all") => void;
  /** Official road changes from the server (everyone sees them); reruns if they differ. */
  setOfficialRoadChanges: (changes: Record<string, RoadChange>) => void;
  remove: (name: string) => void;
  /** Save the current uploads and settings as a named version; returns it. */
  saveVersion: (name: string) => SavedVersion;
  /** Load a saved version: base files plus its files, its settings, rerun. */
  loadVersion: (id: string) => void;
  renameVersion: (id: string, name: string) => void;
  /** Deletes the saved copy only; the rankings on screen don't change. */
  deleteVersion: (id: string) => void;
  /** Add a version opened from a downloaded file and load it. */
  openVersion: (version: SavedVersion) => void;
};
type SavedState = Pick<
  State,
  | "welcomeSeen"
  | "dark"
  | "colorblindMode"
  | "primary"
  | "textSize"
  | "font"
  | "boldText"
  | "files"
  | "results"
  | "previous"
  | "settings"
  | "aliases"
  | "capacityPresets"
  | "crashPointsVisible"
  | "mapLayerOrder"
  | "mapLayersVisible"
  | "mapLayerStyles"
  | "wardOverrides"
  | "mapWardNames"
  | "mapWardFills"
  | "basemap"
  | "basemapLabels"
  | "collapsed"
  | "savedVersions"
  | "activeVersionId"
  | "cloudVersions"
  | "cloudCopyAsked"
  | "lastChange"
  | "lastImportReports"
  | "dataEvent"
  | "tourResume"
  | "sidebarCollapsed"
  | "mapPanelCollapsed"
  | "rankMovesFrom"
  | "hideRankMoves"
  | "compareMode"
  | "showStatusLabels"
  | "feedbackLog"
  | "sentReports"
  | "recentAccounts"
  | "homePins"
  | "recentViews"
  | "forYouHidden"
  | "ward"
  | "rankKind"
  | "rankCitywide"
>;
export const flowStorage = createFlowStorage<SavedState>(Storage, (error) => {
  useFlow.setState({
    persistenceError: error instanceof Error ? error.message : String(error),
  });
});
/**
 * Zustand saves on every state change, even before the saved state has been
 * read. An early change (sign-in becoming available, startup progress) would
 * then write the default state over the person's saved data, and a reload
 * right after would lose it. Saves wait until the saved state has loaded.
 */
const hydratedStorage: typeof flowStorage = {
  ...flowStorage,
  setItem: (key, value) =>
    useFlow.getState()?.hydrated ? flowStorage.setItem(key, value) : undefined,
};
/** The ranks before a data change, or null when no road moved. */
export function movesSince(before: Results | null, after: Results) {
  if (!before) return { rankMovesFrom: null, hideRankMoves: false };
  const snapshot = rankSnapshot(before);
  return {
    rankMovesFrom: anyRankMoves(snapshot, after) ? snapshot : null,
    hideRankMoves: false,
  };
}

export const useFlow = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      persistenceError: null,
      welcomeSeen: false,
      ward: 1,
      rankKind: "collisions",
      rankCitywide: false,
      dark: false,
      colorblindMode: false,
      primary: defaultPrimary,
      textSize: null,
      font: "default",
      boldText: false,
      files: [],
      results: null,
      previous: null,
      settings: defaultSettings,
      aliases: {},
      capacityPresets: [],
      selected: null,
      mapReset: 0,
      crashPointsVisible: false,
      mapLayerOrder: [...defaultMapLayerOrder],
      mapLayersVisible: { ...defaultMapLayersVisible },
      mapLayerStyles: normalizeLayerStyles(undefined),
      wardOverrides: {},
      mapScopeWard: 1,
      layersFocus: undefined,
      explain: null,
      roadChangeFor: null,
      mapWardNames: true,
      mapWardFills: true,
      mapCrashYear: undefined,
      basemap: "map",
      basemapLabels: true,
      tour: null,
      tourResume: null,
      tourPaused: null,
      compareMode: false,
      officialVersion: null,
      officialToast: null,
      compareView: null,
      compareStash: null,
      online: true,
      sidebarCollapsed: false,
      mapPanelCollapsed: false,
      recentRoads: [],
      offlineNotice: 0,
      rankMovesFrom: null,
      hideRankMoves: false,
      showStatusLabels: true,
      feedbackLog: [],
      sentReports: [],
      recentAccounts: [],
      inboxUnread: 0,
      homePins: [],
      recentViews: [],
      forYouHidden: false,
      guestNoticeDismissed: false,
      rankFocus: null,
      installOpen: false,
      collapsed: {},
      savedVersions: [],
      activeVersionId: null,
      cloudAvailable: false,
      cloudUser: null,
      cloudNotice: null,
      lastChange: null,
      lastImportReports: [],
      dataEvent: null,
      changeOpen: false,
      cloudVersions: [],
      cloudCopyAsked: {},
      set,
      commit: (files, label = "Updated data") => {
        const state = get();
        const results = runPipeline(
          combine(files),
          state.settings,
          new Date().toISOString(),
        );
        set({
          files,
          results,
          // Compared with what was loaded before, shown right away and kept.
          // (An import sets its reports right after.)
          lastImportReports: [],
          lastChange: compareResults(
            state.results,
            results,
            label,
            undefined,
            effectiveWatchLine(state),
          ),
          dataEvent: { kind: "updated", at: results.runAt },
          ...movesSince(state.results, results),
          changeOpen: true,
          // New data on screen is no longer the loaded saved version.
          activeVersionId: null,
          previous: {
            files: state.files,
            results: state.results,
            settings: state.settings,
          },
        });
      },
      rerun: (input) => {
        const state = get();
        const results = runPipeline(
          combine(state.files),
          input,
          new Date().toISOString(),
        );
        set({
          // The pipeline's settings (lane overrides moved into road changes).
          settings: results.settings,
          results,
          previous: {
            files: state.files,
            results: state.results,
            settings: state.settings,
          },
        });
      },
      restoreOfficial: () => {
        const state = get();
        const files = state.files.filter(
          (f) => isFoundation(f) || f.referenceOnly,
        );
        // Lane and capacity overrides would change official values; keep only
        // the match distance, which official results don't use.
        const settings = {
          ...defaultSettings,
          matchDistance: state.settings.matchDistance,
          // Official road changes are part of the official rankings.
          officialRoadChanges: state.settings.officialRoadChanges,
        };
        const results = runPipeline(
          combine(files),
          settings,
          new Date().toISOString(),
        );
        set({
          files,
          settings,
          // Back to the bundled rankings; saved versions are kept.
          activeVersionId: null,
          dataEvent: { kind: "restored", at: new Date().toISOString() },
          ...movesSince(state.results, results),
          results,
          previous: {
            files: state.files,
            results: state.results,
            settings: state.settings,
          },
        });
      },
      savePreset: (preset) => {
        if (preset.id === officialPresetId)
          throw new Error(
            "The default ACOG preset can't be changed. Use Save as new.",
          );
        const state = get();
        const capacityPresets = [
          ...state.capacityPresets.filter((p) => p.id !== preset.id),
          preset,
        ];
        set({ capacityPresets });
        if (state.settings.capacityPreset?.id === preset.id)
          get().rerun({ ...state.settings, capacityPreset: preset });
      },
      deletePreset: (id) => {
        const state = get();
        set({
          capacityPresets: state.capacityPresets.filter((p) => p.id !== id),
        });
        if (state.settings.capacityPreset?.id === id)
          get().applyPreset(officialPresetId);
      },
      applyPreset: (id) => {
        const state = get();
        const preset =
          id === officialPresetId
            ? undefined
            : state.capacityPresets.find((p) => p.id === id);
        if (id !== officialPresetId && !preset)
          throw new Error("That capacity preset no longer exists.");
        get().rerun({ ...state.settings, capacityPreset: preset });
      },
      setCombinedWeight: (weight) => {
        const state = get();
        const w = cleanWeight(weight);
        if (cleanWeight(state.settings.combinedWeight ?? 50) === w) return;
        set({
          settings: { ...state.settings, combinedWeight: w },
          results: state.results ? reweight(state.results, w) : state.results,
        });
      },
      setCapacityLevel: (level) => {
        const state = get();
        if ((state.settings.capacityLevel ?? "e") === level) return;
        get().rerun({ ...state.settings, capacityLevel: level });
      },
      saveRoadChange: (id, change) => {
        const state = get();
        get().rerun({
          ...state.settings,
          roadChanges: { ...state.settings.roadChanges, [id]: cleanChange(change) },
        });
      },
      undoRoadChange: (id) => {
        const state = get();
        const roadChanges = { ...state.settings.roadChanges };
        if (id === "all") {
          if (!Object.keys(roadChanges).length) return;
          get().rerun({ ...state.settings, roadChanges: {} });
          return;
        }
        if (!roadChanges[id]) return;
        delete roadChanges[id];
        get().rerun({ ...state.settings, roadChanges });
      },
      setOfficialRoadChanges: (changes) => {
        const state = get();
        if (JSON.stringify(changes) === JSON.stringify(state.settings.officialRoadChanges ?? {}))
          return;
        const settings = { ...state.settings, officialRoadChanges: changes };
        if (!state.results) {
          set({ settings });
          return;
        }
        const results = runPipeline(combine(state.files), settings, new Date().toISOString());
        set({ settings: results.settings, results, ...movesSince(state.results, results) });
      },
      undo: () => {
        const prev = get().previous;
        if (prev) set({ ...prev, previous: null });
      },
      saveVersion: (name) => {
        const state = get();
        const version: SavedVersion = {
          id: newVersionId(),
          name: cleanVersionName(name) || "Saved version",
          savedAt: new Date().toISOString(),
          uploads: state.files.filter(isPersonalUpload),
          settings: state.settings,
        };
        set({
          savedVersions: [version, ...state.savedVersions],
          activeVersionId: version.id,
        });
        return version;
      },
      loadVersion: (id) => {
        const state = get();
        // A version saved on this device or in the signed-in account.
        const version = [...state.savedVersions, ...state.cloudVersions].find(
          (v) => v.id === id,
        );
        if (!version) throw new Error("That saved version no longer exists.");
        const files = [
          ...state.files.filter(isFoundation),
          ...version.uploads,
        ];
        const results = runPipeline(
          combine(files),
          // Today's official road changes, not the ones saved with the version.
          {
            ...version.settings,
            officialRoadChanges: state.settings.officialRoadChanges,
          },
          new Date().toISOString(),
        );
        set({
          files,
          settings: results.settings,
          results,
          lastImportReports: [],
          lastChange: compareResults(
            state.results,
            results,
            `Loaded saved version “${version.name}”`,
            undefined,
            effectiveWatchLine(state),
          ),
          changeOpen: true,
          dataEvent: { kind: "updated", at: results.runAt },
          ...movesSince(state.results, results),
          activeVersionId: version.id,
          previous: {
            files: state.files,
            results: state.results,
            settings: state.settings,
          },
        });
      },
      renameVersion: (id, name) => {
        const clean = cleanVersionName(name);
        if (!clean) return;
        set({
          savedVersions: get().savedVersions.map((v) =>
            v.id === id ? { ...v, name: clean } : v,
          ),
        });
      },
      deleteVersion: (id) => {
        const state = get();
        set({
          savedVersions: state.savedVersions.filter((v) => v.id !== id),
          activeVersionId:
            state.activeVersionId === id ? null : state.activeVersionId,
        });
      },
      openVersion: (version) => {
        const state = get();
        set({
          savedVersions: [
            version,
            ...state.savedVersions.filter((v) => v.id !== version.id),
          ],
        });
        get().loadVersion(version.id);
      },
      remove: (name) =>
        get().commit(
          get().files.filter((f) => f.source === "base" || f.name !== name),
          `Removed ${name}`,
        ),
    }),
    {
      name: "norman-flow-v1",
      version: 1,
      skipHydration: true,
      storage: hydratedStorage,
      migrate: (persisted, version) => {
        const saved = persisted as Partial<SavedState>;
        if (version !== 0) return saved as SavedState;
        // The corrected official export supersedes the entire old analysis.
        // Keep standalone FY traffic inputs as references for the Excel tool.
        const files = (saved.files ?? [])
          .filter(
            (f) =>
              /(?:^|[^a-z\d])fy[ _-]*(?:20)?\d{2}(?![a-z\d])/i.test(f.name) &&
              f.data.traffic.length > 0 &&
              !f.data.segments.length &&
              !f.data.wards.length &&
              !f.data.collisions.length &&
              !f.data.crashPoints &&
              !f.data.summaries,
          )
          .map((f) => ({
            ...f,
            source: "uploaded" as const,
            referenceOnly: true,
          }));
        return {
          ...saved,
          files,
          results: null,
          previous: null,
          settings: {
            ...defaultSettings,
            matchDistance:
              saved.settings?.matchDistance ?? defaultSettings.matchDistance,
          },
        } as SavedState;
      },
      merge: (persisted, current) => {
        const saved = {
          ...(persisted as Partial<SavedState> & { colorblind?: boolean }),
        };
        // `colorblind` was an earlier, removed setting; the current one is
        // `colorblindMode`, so an old saved value never turns it on.
        delete saved.colorblind;
        // Presenting mode was removed; drop an old saved value.
        delete (saved as { presenting?: unknown }).presenting;
        const savedWard =
          typeof saved.ward === "number" &&
          Number.isInteger(saved.ward) &&
          saved.ward >= 1 &&
          saved.ward <= 8
            ? saved.ward
            : undefined;
        // Old lane overrides become road changes (the saved results already
        // include them, so they don't need a rerun).
        if (saved.settings && Object.keys(saved.settings.laneOverrides ?? {}).length)
          saved.settings = migrateLaneOverrides(
            saved.settings,
            saved.results?.segments ?? [],
          );
        return {
          ...current,
          ...saved,
          mapLayerOrder: normalizeLayerOrder(saved.mapLayerOrder),
          mapLayersVisible: normalizeLayersVisible(saved.mapLayersVisible),
          mapLayerStyles: normalizeLayerStyles(saved.mapLayerStyles),
          wardOverrides: normalizeWardOverrides(saved.wardOverrides),
          homePins: normalizePins(saved.homePins),
          recentViews: normalizeRecent(saved.recentViews),
          forYouHidden: saved.forYouHidden === true,
          feedbackLog: recentSends(saved.feedbackLog),
          sentReports: recentReports<SentReport>(saved.sentReports),
          recentAccounts: normalizeRecentAccounts(saved.recentAccounts),
          mapWardNames: saved.mapWardNames !== false,
          mapWardFills: saved.mapWardFills !== false,
          // Rankings and the map reopen on the ward and list last viewed.
          ward: savedWard ?? 1,
          rankKind: (["collisions", "vc", "combined"] as const).includes(
            saved.rankKind as RankKind,
          )
            ? (saved.rankKind as RankKind)
            : "collisions",
          rankCitywide: saved.rankCitywide === true,
          // The map's ward focus starts on the same ward (Ward 1 at first).
          mapScopeWard:
            saved.rankCitywide === true ? undefined : (savedWard ?? 1),
          basemap: saved.basemap === "satellite" ? "satellite" : "map",
          textSize: textSizes.some((t) => t.id === saved.textSize)
            ? (saved.textSize as TextSizeId)
            : null,
          font: savedFontChoice(saved.font),
          boldText: saved.boldText === true,
          // Earlier shades move to today's, so the chosen color stays.
          primary: savedAppColor(saved.primary),
        };
      },
      partialize: (s) => ({
        welcomeSeen: s.welcomeSeen,
        dark: s.dark,
        colorblindMode: s.colorblindMode,
        primary: s.primary,
        textSize: s.textSize,
        font: s.font,
        boldText: s.boldText,
        files: s.files,
        // While an earlier version is shown, the real results are saved.
        results: s.compareStash ? s.compareStash.results : s.results,
        previous: s.previous,
        settings: s.settings,
        aliases: s.aliases,
        capacityPresets: s.capacityPresets,
        crashPointsVisible: s.crashPointsVisible,
        mapLayerOrder: s.mapLayerOrder,
        mapLayersVisible: s.mapLayersVisible,
        mapLayerStyles: s.mapLayerStyles,
        wardOverrides: s.wardOverrides,
        mapWardNames: s.mapWardNames,
        mapWardFills: s.mapWardFills,
        basemap: s.basemap,
        basemapLabels: s.basemapLabels,
        collapsed: s.collapsed,
        savedVersions: s.savedVersions,
        activeVersionId: s.activeVersionId,
        cloudVersions: s.cloudVersions,
        cloudCopyAsked: s.cloudCopyAsked,
        lastChange: s.lastChange,
        lastImportReports: s.lastImportReports,
        dataEvent: s.dataEvent,
        tourResume: s.tourResume,
        sidebarCollapsed: s.sidebarCollapsed,
        mapPanelCollapsed: s.mapPanelCollapsed,
        rankMovesFrom: s.compareStash
          ? s.compareStash.rankMovesFrom
          : s.rankMovesFrom,
        hideRankMoves: s.compareStash
          ? s.compareStash.hideRankMoves
          : s.hideRankMoves,
        compareMode: s.compareMode,
        officialVersion: s.officialVersion,
        showStatusLabels: s.showStatusLabels,
        feedbackLog: s.feedbackLog,
        sentReports: s.sentReports,
        recentAccounts: s.recentAccounts,
        homePins: s.homePins,
        recentViews: s.recentViews,
        forYouHidden: s.forYouHidden,
        ward: s.ward,
        rankKind: s.rankKind,
        rankCitywide: s.rankCitywide,
      }),
      onRehydrateStorage: () => (_state, error) => {
        useFlow.setState({
          hydrated: true,
          ...(error ? { persistenceError: String(error) } : {}),
        });
      },
    },
  ),
);

/** True for a signed-in City admin (profiles.role = 'admin'). */
export const isAdminState = (s: Pick<State, "cloudUser">) =>
  s.cloudUser?.role === "admin";
export const useIsAdmin = () => useFlow(isAdminState);

/** Who's taking a tour: guests skip account steps; admins see admin steps. */
export const tourAccessState = (s: Pick<State, "cloudUser">) => ({
  signedIn: !!s.cloudUser,
  admin: isAdminState(s),
});
export function useTourAccess() {
  const signedIn = useFlow((s) => !!s.cloudUser);
  const admin = useIsAdmin();
  return useMemo(() => ({ signedIn, admin }), [signedIn, admin]);
}

/**
 * The watch line in use: a City admin's own setting, or 0.80 for everyone
 * else (signed in or not). It only ever changes that admin's own view.
 */
export const effectiveWatchLine = (s: Pick<State, "cloudUser">) =>
  (isAdminState(s) && s.cloudUser?.watchLine) || defaultWatchLine;
/** The watch line in use (see effectiveWatchLine). Re-renders when it changes. */
export const useWatchLine = () => useFlow(effectiveWatchLine);
