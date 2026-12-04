import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Download,
  FileText,
  Gauge,
  Pin,
  PinOff,
  type LucideIcon,
  Search,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { setAccountPrefs } from "../../services/cloud/prefs";
import { useTabScrollTop } from "../../services/tabScroll";
import { rankMove, type RankMove } from "../../analysis/rankMoves";

import { dataChipText, describeDataset, officialInfoOf } from "../../services/dataset";
import { Pressable, ScrollView, View } from "react-native";
import {
  cityLists,
  cleanWeight,
  rankSegments,
  resultsWeight,
  sortRankingRows,
  tiedRanks,
  type RankingSort,
  type SortDirection,
} from "../../analysis/rankings";
import type { RankKind, SegmentResult } from "../../analysis/types";
import { DataChip } from "../../components/DataChip";
import { CapacityLevelPicker, CombinedWeighting, WhatIfBanners } from "../../components/CapacityTools";
import { PinButton } from "../../components/PinButton";
import { kinds, sortFields, sorts } from "../../config/rankingOptions";
import { HeaderButtons } from "../../components/HeaderButtons";
import { SegmentColumns, SegmentRow } from "../../components/SegmentRow";
import { VcChart } from "../../components/VcChart";
import {
  Collapsible,
  SectionToggle,
  useSectionOpen,
} from "../../components/Collapsible";
import { FadeUp, FocusFade } from "../../components/motion";
import {
  desktopContentWidth,
  useDesktopLayout,
} from "../../components/desktopLayout";
import { Sheet } from "../../components/Sheet";
import { useTourTarget } from "../../components/tourTargets";
import {
  Button,
  Empty,
  HeaderBand,
  Input,
  Row,
  boxRadius,
  Screen,
  T,
  Toggle,
} from "../../components/ui";
import { download, pdfType } from "../../services/download";
import { rankingsPdf } from "../../services/rankingsPdf";
import { exportWorkbook, whatIfLine } from "../../services/export";
import { cleaningChoiceLines } from "../../services/cleaningReport";
import { combine, isPersonalUpload, useFlow, useIsAdmin, useWatchLine } from "../../store/useFlow";
import { partialCrashYear } from "../../config/crashCleaning";
import { roadLabel } from "../../analysis/chatRoads";
import { displayRoad } from "../../analysis/roads";
import { fonts, useTheme } from "../../theme";

const directions = ["ascending", "descending"] as const;

/** ↑/↓ from the official 50/50 rank (New when it wasn't ranked there). */
function weightMove(official: number | undefined, now: number | undefined): RankMove | undefined {
  if (now === undefined) return undefined;
  if (official === undefined) return { kind: "new" };
  if (official === now) return undefined;
  return official > now ? { kind: "up", places: official - now } : { kind: "down", places: now - official };
}

export default function Rankings() {
  const admin = useIsAdmin();
  const desktop = useDesktopLayout();
  const c = useTheme(),
    ward = useFlow((s) => s.ward),
    result = useFlow((s) => s.results);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useTabScrollTop("/ranks", scroll);
  // The toolbar scrolls with the list (first in the scroll content).
  const wardsTarget = useTourTarget("ranks-wards", scroll);
  const firstTarget = useTourTarget("ranks-first", scroll);
  const metricsTarget = useTourTarget("ranks-metrics", scroll);
  const sortTarget = useTourTarget("ranks-sort", scroll);
  const exportTarget = useTourTarget("ranks-export", scroll);
  const pdfTarget = useTourTarget("ranks-pdf", scroll);
  const glanceTarget = useTourTarget("ranks-glance", scroll);
  const weightingTarget = useTourTarget("ranks-weighting", scroll);
  const pinTarget = useTourTarget("ranks-pin", scroll);
  const showStatus = useFlow((st) => st.showStatusLabels);
  const watchLine = useWatchLine();
  // Opens on the ward and list last viewed (saved, and synced to the account).
  const [kind, setKind] = useState<RankKind>(() => useFlow.getState().rankKind),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState<RankingSort>("rank"),
    [direction, setDirection] = useState<SortDirection>(),
    [limit, setLimit] = useState(20),
    [sheet, setSheet] = useState<"" | "kind" | "ward" | "sort" | "download">(
      "",
    ),
    [searchOpen, setSearchOpen] = useState(false),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [allWards, setAllWards] = useState(() => useFlow.getState().rankCitywide),
    [highlight, setHighlight] = useState<{
      id: string;
      key: number;
      /** Outline only for a few seconds (from the chatbot). */
      brief?: boolean;
    } | null>(null),
    [faded, setFaded] = useState(0),
    [notice, setNotice] = useState(""),
    [handledFocus, setHandledFocus] = useState(0);
  // Deep links (chatbot buttons): /ranks?ward=5&list=collisions opens that
  // ward and list. The link becomes a rankFocus, so it's handled like the
  // other "open a list" requests below.
  const {
    ward: linkWard,
    list: linkList,
    w: linkWeight,
  } = useLocalSearchParams<{
    ward?: string;
    list?: string;
    /** A shared link's Combined weighting (V/C %). */
    w?: string;
  }>();
  useEffect(() => {
    if (linkWeight === undefined || linkWeight === "") return;
    useFlow.getState().setCombinedWeight(cleanWeight(linkWeight));
    router.setParams({ w: undefined });
  }, [linkWeight]);
  useEffect(() => {
    const w = linkWard,
      list = linkList;
    if (!w && !list) return;
    const target: number | "all" =
      w === "all" ? "all" : Number(w) >= 1 && Number(w) <= 8 ? Number(w) : "all";
    const kind = (["combined", "vc", "collisions"] as const).find(
      (k) => k === list,
    );
    const st = useFlow.getState();
    st.set({
      ...(target !== "all" && { ward: target }),
      rankFocus: {
        id: "",
        ward: target,
        kind,
        key: (st.rankFocus?.key ?? 0) + 1,
      },
    });
    router.setParams({ ward: undefined, list: undefined });
  }, [linkWard, linkList]);
  // The map's "See its rank" asks to show one segment: pick a list that has it,
  // clear search and sort, and make sure its row is loaded.
  const rankFocus = useFlow((s) => s.rankFocus);
  // A focus without a segment (Home's "ranked roads" tile) only opens a list.
  if (rankFocus && rankFocus.key !== handledFocus && result && !rankFocus.id) {
    setHandledFocus(rankFocus.key);
    setAllWards(rankFocus.ward === "all");
    if (rankFocus.kind) setKind(rankFocus.kind);
    setLimit(20);
    setHighlight(null);
    setNotice("");
  } else if (rankFocus && rankFocus.key !== handledFocus && result) {
    setHandledFocus(rankFocus.key);
    setAllWards(false);
    setQuery("");
    setSort("rank");
    setDirection(undefined);
    // A ward that doesn't have the segment falls back to citywide.
    const city =
      rankFocus.ward === "all" ||
      !result.segments
        .find((s) => s.id === rankFocus.id)
        ?.wards.includes(rankFocus.ward);
    const lists = city
      ? cityLists(result)
      : result.wards[rankFocus.ward as number];
    const found = (
      [
        rankFocus.kind ?? kind,
        kind,
        "combined",
        "vc",
        "collisions",
      ] as RankKind[]
    ).find((k) => lists?.[k].some((s) => s.id === rankFocus.id));
    if (found) {
      const index = lists[found].findIndex((s) => s.id === rankFocus.id);
      setAllWards(city);
      setKind(found);
      setLimit(Math.max(20, Math.ceil((index + 1) / 20) * 20));
      setHighlight({
        id: rankFocus.id,
        key: rankFocus.key,
        brief: rankFocus.brief,
      });
      setNotice("");
    } else {
      const segment = result.segments.find((s) => s.id === rankFocus.id);
      setHighlight(null);
      setNotice(
        segment
          ? `${roadLabel(segment)} isn’t ranked ${rankFocus.ward === "all" ? "across all wards" : `in Ward ${rankFocus.ward}`}${segment.preparedStatus ? ` (${segment.preparedStatus.replace(/^Not ranked - /, "")})` : ""}.`
          : "That segment isn’t in the loaded rankings.",
      );
    }
  }
  // "Moved since last update": ↑/↓ against the ranks before the last data
  // change, until the next one (or Hide changes).
  const movesFrom = useFlow((s) => s.rankMovesFrom);
  const hideMoves = useFlow((s) => s.hideRankMoves);
  const showMoves = Boolean(movesFrom) && !hideMoves;
  const moveField = {
    collisions: "collisionRank",
    vc: "vcRank",
    combined: "combinedRank",
  } as const;
  // A custom Combined weighting: ↑/↓ against the official 50/50 list.
  const weight = resultsWeight(result);
  const officialCombined = useMemo(() => {
    if (kind !== "combined" || weight === 50 || !result) return null;
    const segs = allWards
      ? result.segments
      : result.segments.filter((x) => x.wards.includes(ward));
    return new Map(
      rankSegments(segs, 50).combined.map((x) => [x.id, x.combinedRank!]),
    );
  }, [kind, weight, result, allWards, ward]);
  const moveOf = (s: SegmentResult) =>
    officialCombined
      ? weightMove(officialCombined.get(s.id), s.combinedRank)
      : showMoves && movesFrom
      ? rankMove(
          movesFrom,
          allWards ? "all" : ward,
          kind,
          s.id,
          s[moveField[kind]],
        )
      : undefined;
  const openChanges = () => useFlow.getState().set({ changeOpen: true });
  // Remember the ward and list for next time (device and account), and
  // open the map's ward focus on the same ward.
  useEffect(() => {
    const state = useFlow.getState();
    if (
      state.rankKind === kind &&
      state.rankCitywide === allWards &&
      state.mapScopeWard === (allWards ? undefined : ward)
    )
      return;
    void setAccountPrefs({ rankKind: kind, rankCitywide: allWards, ward });
    useFlow.setState({ mapScopeWard: allWards ? undefined : ward });
  }, [kind, allWards, ward]);
  // Row positions, for scrolling to the highlighted row. The first row sits
  // in its own container (the tour target), the rest in a second one.
  const containerY = useRef({ first: 0, rest: 0 });
  // Offset of the content wrapper (below the header) in the scroll view.
  const contentY = useRef(0);
  const rowY = useRef<
    Record<string, { container: "first" | "rest"; y: number }>
  >({});
  useEffect(() => {
    if (!highlight) return;
    // Wait for the list to lay out at its new length before scrolling, then
    // once more in case a list switch (the V/C chart appearing, another tab
    // coming into view) moved the row while scrolling.
    const go = () => {
      const row = rowY.current[highlight.id];
      if (row)
        scroll.current?.scrollTo({
          y: Math.max(
            0,
            contentY.current + containerY.current[row.container] + row.y - 140,
          ),
          animated: true,
        });
    };
    const first = setTimeout(go, 350);
    const second = setTimeout(go, 900);
    // A brief highlight (from the chatbot) drops its outline after 4 s.
    const fade = highlight.brief
      ? setTimeout(() => setFaded(highlight.key), 4000)
      : undefined;
    return () => {
      clearTimeout(first);
      clearTimeout(second);
      if (fade) clearTimeout(fade);
    };
  }, [highlight]);
  const outlined = (id: string) =>
    highlight?.id === id && faded !== highlight.key;
  const clearFocus = () => {
    setHighlight(null);
    setNotice("");
  };
  const citywide = useMemo(
    () => (result ? cityLists(result) : { combined: [], vc: [], collisions: [] }),
    [result],
  );
  const kindInfo = kinds.find((k) => k.key === kind)!;
  const order =
    direction ??
    (sort === "rank" || sort === "road" || sort === "combinedScore"
      ? "ascending"
      : "descending");
  const orderLabels =
    sort === "road"
      ? { ascending: "A–Z", descending: "Z–A" }
      : { ascending: "Lowest to highest", descending: "Highest to lowest" };
  const rows = useMemo(
    () =>
      sortRankingRows(
        (allWards
          ? citywide[kind]
          : (result?.wards[ward]?.[kind] ?? [])
        ).filter((s) => {
          const q = query.toLowerCase();
          return (
            s.road.toLowerCase().includes(q) ||
            displayRoad(s.road).toLowerCase().includes(q)
          );
        }),
        kind,
        sort,
        order,
      ),
    [allWards, citywide, kind, result, ward, query, sort, order],
  );
  // Ranks shared by two or more segments in the current list (shown "#2 (tie)").
  const ties = useMemo(
    () => tiedRanks(allWards ? citywide : result?.wards[ward]),
    [allWards, citywide, result, ward],
  );
  // A bar in the V/C chart opens its row: clear the search, load enough rows
  // for it, then highlight, expand and scroll to it (as "See its rank" does).
  const scopeLists = allWards ? citywide : result?.wards[ward];
  function showSegment(id: string) {
    setQuery("");
    setNotice("");
    const all = sortRankingRows(scopeLists?.[kind] ?? [], kind, sort, order);
    const index = all.findIndex((s) => s.id === id);
    if (index < 0) return;
    setLimit((n) => Math.max(n, Math.ceil((index + 1) / 20) * 20));
    setHighlight({ id, key: Date.now() });
  }
  const [listOpen, toggleList] = useSectionOpen(`ranks.list.${kind}`);
  // Desktop: the ranked list sits in one rounded white box, split across
  // its two containers (the first row is the tour target).
  const listBox = (half: "top" | "bottom") =>
    ({
      backgroundColor: c.surface,
      borderColor: c.divider,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      overflow: "hidden",
      ...(half === "top"
        ? {
            borderTopWidth: 1,
            borderTopLeftRadius: boxRadius,
            borderTopRightRadius: boxRadius,
            paddingTop: 16,
          }
        : {
            borderBottomWidth: 1,
            borderBottomLeftRadius: boxRadius,
            borderBottomRightRadius: boxRadius,
          }),
    }) as const;
  const listHeader = (
    <>
      <Row style={{ alignItems: "flex-end" }}>
        <T heading size={19}>
          {allWards ? "All of Norman" : `Ward ${ward}`}
        </T>
        <T muted size={12}>
          {result ? rows.length : 0} ranked
        </T>
      </Row>
      <T muted size={12} style={{ marginTop: 2, marginBottom: 6 }}>
        {kindInfo.description}
      </T>
    </>
  );
  const listHeaderToggle = (
    <SectionToggle
      open={listOpen}
      onToggle={toggleList}
      label={`${allWards ? "All of Norman" : `Ward ${ward}`} ${kindInfo.label} list`}
    >
      {listHeader}
    </SectionToggle>
  );
  // Rows fade up when the tab or ward changes.
  const listKey = `${kind}-${allWards ? "city" : ward}`;
  // A new highlight remounts its row so it opens expanded.
  const rowKey = (id: string) =>
    highlight?.id === id ? `${id}:${highlight.key}` : id;
  // PDF of the ward (or Citywide) and ranking showing, with its search and
  // sort: every row, over as many pages as needed.
  async function savePdf() {
    if (!result) return;
    const { files, dataEvent } = useFlow.getState();
    const uploads = files.filter(
      isPersonalUpload,
    ).length;
    const scope = allWards ? "All wards" : `Ward ${ward}`;
    const shown = rows;
    const view = [
      `Sorted by ${sorts[sort].toLowerCase()}, ${orderLabels[order].toLowerCase()}`,
      query ? `search “${query}”` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    setBusy(true);
    try {
      await download(
        rankingsPdf({
          kind,
          scope,
          rows: shown,
          ties: ties[kind],
          dataDate: dataChipText(dataEvent, uploads, officialInfoOf(files)),
          view,
          watchLine,
          weight,
          whatIf: result ? whatIfLine(result) || undefined : undefined,
          partialYear: partialCrashYear(
            (combine(useFlow.getState().files).crashPoints ?? []).map((p) => p.date),
          )?.text,
        }),
        `Norman-Flow-${scope.replace(" ", "-")}-${kindInfo.label.replace(/[^A-Za-z]+/g, "-")}.pdf`,
        pdfType,
      );
      setStatus("PDF downloaded.");
    } catch (e) {
      setStatus(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function save(all: boolean, city = false) {
    if (!result) return;
    setBusy(true);
    const { files, settings } = useFlow.getState();
    const dataset = describeDataset(result, files, settings);
    try {
      await download(
        await exportWorkbook(
          result,
          city ? "citywide" : all ? undefined : ward,
          dataset.header,
          cleaningChoiceLines(files),
        ),
        `Norman-Flow-${dataset.fileTag}-${city ? "Citywide" : all ? "All-Wards" : "Ward-" + ward}.xlsx`,
      );
      setSheet("");
      setStatus("Workbook exported.");
    } catch (e) {
      setStatus(String(e));
    } finally {
      setBusy(false);
    }
  }
  // What differs from how the page opens (Collisions, Ward 1, final rank).
  const changed = {
    kind: kind !== "collisions",
    ward: allWards || ward !== 1,
    sort: sort !== "rank" || (direction !== undefined && order !== "ascending"),
  };
  // Ward lists first (the City's brief); all wards together is for reference.
  const scope = allWards ? "All wards" : `Ward ${ward}`;
  const summary = [
    scope,
    kindInfo.label,
    `${result ? rows.length : 0} ranked`,
    query.trim() ? `“${query.trim()}”` : "",
    changed.sort ? `${sorts[sort]}, ${orderLabels[order].toLowerCase()}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const chooseKind = (value: RankKind) => {
    setSheet("");
    if (kind === value) return;
    clearFocus();
    setKind(value);
    if (sort === "combinedScore") setSort("rank");
    setLimit(20);
  };
  const chooseWard = (value: number | "all") => {
    setSheet("");
    clearFocus();
    setAllWards(value === "all");
    if (value !== "all") useFlow.getState().set({ ward: value });
    setLimit(20);
  };
  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
  };
  const sheetTitle = {
    "": "",
    kind: "Ranking",
    ward: "Ward",
    sort: "Sort",
    download: "Download",
  }[sheet];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Screen
        wide
        scrollRef={scroll}
        style={{ paddingHorizontal: desktop ? 8 : 0, paddingTop: 0 }}
      >
        {/* The title and toolbar scroll with the list: nothing is pinned. */}
        <View
          style={{
            width: "100%",
            maxWidth: desktop ? desktopContentWidth : undefined,
            alignSelf: "center",
            paddingHorizontal: desktop ? 20 : 0,
            paddingTop: desktop ? 28 : 0,
          }}
        >
          <HeaderBand bleed={0} top={0} style={{ paddingTop: 20 }}>
            <View style={{ paddingHorizontal: desktop ? 0 : 16, gap: 8 }}>
              <Row style={{ gap: 12 }}>
                <T heading size={30} style={{ flex: 1 }}>
                  Rankings
                </T>
                <HeaderButtons onHeader={!desktop} />
              </Row>
              <DataChip />
            </View>
          </HeaderBand>
          <View
            {...wardsTarget}
            style={{
              paddingHorizontal: desktop ? 0 : 16,
              paddingTop: 10,
              paddingBottom: 6,
              gap: 6,
              borderBottomWidth: 1,
              borderColor: c.divider,
            }}
          >
            {/* No sideways scrolling: two rows that always fit (one on
                desktop when there's room). Every button is 44px tall with
                the same border, and the rows leave room for focus rings. */}
            <View
              accessibilityLabel="Ranking options"
              style={{
                flexDirection: desktop ? "row" : "column",
                flexWrap: desktop ? "wrap" : undefined,
                alignItems: desktop ? "center" : "stretch",
                gap: 8,
                paddingVertical: 4,
              }}
            >
              {/* Row 1: the ranking and ward dropdowns, or the search box. */}
              {searchOpen ? (
                <View
                  style={desktop ? { flexGrow: 1, minWidth: 280 } : undefined}
                >
                  <Input
                    search
                    autoFocus
                    placeholder="Search roads"
                    accessibilityLabel="Search roads"
                    value={query}
                    onChangeText={(value) => {
                      setQuery(value);
                      setLimit(20);
                    }}
                    returnKeyType="search"
                    autoCorrect={false}
                    style={{ minHeight: 48 }}
                    trailing={
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Close search"
                        onPress={closeSearch}
                        style={{
                          width: 44,
                          height: 44,
                          marginRight: -10,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <X size={20} color={c.muted} />
                      </Pressable>
                    }
                  />
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {/* Ward first, then the list (as in the Excel tool). */}
                  <View style={desktop ? undefined : { flex: 1, minWidth: 0 }}>
                    <ToolButton
                      label={scope}
                      accessibilityLabel={`Ward: ${scope}`}
                      changed={changed.ward}
                      onPress={() => setSheet("ward")}
                      fill={!desktop}
                    />
                  </View>
                  <View
                    {...metricsTarget}
                    style={desktop ? undefined : { flex: 1, minWidth: 0 }}
                  >
                    <ToolButton
                      label={kindInfo.label}
                      accessibilityLabel={`Ranking: ${kindInfo.label}`}
                      changed={changed.kind}
                      onPress={() => setSheet("kind")}
                      fill={!desktop}
                    />
                  </View>
                </View>
              )}
              {/* Row 2: what's showing on the left; sort, search, report,
                  download and At a glance on the right. At a glance wraps
                  to its own line on the left when it doesn't fit. */}
              <View
                style={{
                  flexGrow: 1,
                  flexDirection: "row",
                  flexWrap: "wrap",
                  alignItems: "center",
                  columnGap: 8,
                  rowGap: 8,
                }}
              >
                <T
                  muted
                  size={12}
                  accessibilityLiveRegion="polite"
                  // Phones: the full row above the icon buttons, so
                  // "Ward 1 · Collisions · 12 ranked" stays on one line.
                  style={
                    desktop
                      ? { flexGrow: 1, flexBasis: 110, flexShrink: 1 }
                      : { width: "100%" }
                  }
                >
                  {summary}
                </T>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View {...sortTarget}>
                    <ToolButton
                      icon={ArrowUpDown}
                      label={desktop ? "Sort" : undefined}
                      accessibilityLabel={`Sort: ${sorts[sort]}, ${orderLabels[order]}`}
                      changed={changed.sort}
                      onPress={() => setSheet("sort")}
                    />
                  </View>
                  {/* Hidden while the search box is open in row 1. */}
                  {!searchOpen && (
                    <ToolButton
                      icon={Search}
                      accessibilityLabel={
                        query ? `Search roads: ${query}` : "Search roads"
                      }
                      changed={!!query}
                      onPress={() => setSearchOpen(true)}
                    />
                  )}
                  <View {...pdfTarget}>
                    <ToolButton
                      icon={FileText}
                      accessibilityLabel="Save as PDF"
                      onPress={() => void savePdf()}
                    />
                  </View>
                  <View {...exportTarget}>
                    <ToolButton
                      icon={Download}
                      accessibilityLabel="Download rankings"
                      onPress={() => setSheet("download")}
                    />
                  </View>
                </View>
                <View {...glanceTarget}>
                  <ToolButton
                    icon={Gauge}
                    label="At a glance"
                    accessibilityLabel={`At a glance: ${scope}`}
                    onPress={() => router.push("/glance")}
                  />
                </View>
                {/* A ward's rankings can be pinned to Home's "For you". */}
                {!allWards && (
                  <View {...pinTarget}>
                    <PinButton
                      pin={{ type: "ward", ward }}
                      compact={({ pinned, onPress }) => (
                        <ToolButton
                          icon={pinned ? PinOff : Pin}
                          label={pinned ? "Pinned" : "Pin to Home"}
                          accessibilityLabel={
                            pinned
                              ? `Unpin Ward ${ward} from Home`
                              : `Pin Ward ${ward} rankings to Home`
                          }
                          onPress={onPress}
                        />
                      )}
                    />
                  </View>
                )}
              </View>
            </View>
            {showMoves && !officialCombined && (
              // Arrows show how roads moved since the last data change.
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <T size={12} style={{ flexShrink: 1, color: c.ink }}>
                  ↑↓ Changes since the last update
                </T>
                <Pressable
                  accessibilityRole="button"
                  onPress={openChanges}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <T
                    size={12}
                    style={{ fontFamily: fonts.bold, color: c.primaryText }}
                  >
                    What changed
                  </T>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    useFlow.getState().set({ hideRankMoves: true })
                  }
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <T
                    size={12}
                    style={{ fontFamily: fonts.bold, color: c.primaryText }}
                  >
                    Hide changes
                  </T>
                </Pressable>
              </View>
            )}
          </View>
        </View>
        <FocusFade
          style={{ gap: 16 }}
          onLayout={(e) => {
            contentY.current = e.nativeEvent.layout.y;
          }}
        >
          {kind === "vc" && (
            <View style={{ paddingHorizontal: 16 }}>
              <VcChart
                rows={scopeLists?.vc ?? []}
                ties={ties.vc}
                onSelect={showSegment}
              />
            </View>
          )}

          <View
            {...firstTarget}
            onLayout={(e) => {
              firstTarget.onLayout(e);
              containerY.current.first = e.nativeEvent.layout.y;
            }}
            // Desktop: the list is one rounded white box (top half here).
            style={desktop ? listBox("top") : undefined}
          >
            {/* Rows run edge to edge; the header and notes keep the padding. */}
            <View style={{ paddingHorizontal: 16 }}>{listHeaderToggle}</View>
            <Collapsible open={listOpen}>
              {!!notice && (
                <T
                  size={13}
                  accessibilityLiveRegion="polite"
                  style={{
                    padding: 12,
                    marginBottom: 6,
                    marginHorizontal: 16,
                    borderRadius: 14,
                    color: c.primaryDeep,
                    backgroundColor: c.chipTint,
                  }}
                >
                  {notice}
                </T>
              )}
              <WhatIfBanners
                combined={kind === "combined"}
                style={{ marginHorizontal: 16, marginBottom: 8 }}
              />
              {/* Capacity changes V/C, so the level sits above the V/C and
                  Combined lists (collision ranks don't use capacity). */}
              {kind !== "collisions" && (
                <CapacityLevelPicker
                  style={{
                    marginHorizontal: 16,
                    marginBottom: 10,
                    paddingHorizontal: 14,
                    paddingVertical: 4,
                    borderRadius: 16,
                    backgroundColor: c.surface,
                    borderWidth: 1,
                    borderColor: c.divider,
                  }}
                />
              )}
              {kind === "combined" && (
                <View
                  {...weightingTarget}
                  style={{
                    marginHorizontal: 16,
                    marginBottom: 10,
                    padding: 14,
                    borderRadius: 16,
                    backgroundColor: c.surface,
                    borderWidth: 1,
                    borderColor: c.divider,
                  }}
                >
                  <CombinedWeighting />
                  {weight !== 50 && (
                    <T muted size={12} style={{ marginTop: 6 }}>
                      Arrows show each road’s change from the official 50 / 50 list.
                    </T>
                  )}
                </View>
              )}
              {desktop && rows.length > 0 && (
                <View style={{ paddingHorizontal: 16 }}>
                  <SegmentColumns />
                </View>
              )}
              {rows[0] ? (
                <View
                  onLayout={(e) => {
                    rowY.current[rows[0].id] = {
                      container: "first",
                      y: e.nativeEvent.layout.y,
                    };
                  }}
                >
                  <FadeUp key={listKey}>
                    <SegmentRow
                      key={rowKey(rows[0].id)}
                      segment={rows[0]}
                      kind={kind}
                      ties={ties}
                      desktop={desktop}
                      highlighted={outlined(rows[0].id)}
                      move={moveOf(rows[0])}
                      onMovePress={officialCombined ? undefined : openChanges}
                      moveBasis={officialCombined ? "compared with the official 50/50" : undefined}
                    />
                  </FadeUp>
                </View>
              ) : (
                <Empty
                  title={
                    query
                      ? "No matching segments"
                      : result
                        ? "No segments in this list"
                        : "Rankings are waiting for data"
                  }
                  body={
                    query
                      ? "Try another road name."
                      : "Import a rankings file to load the ward lists."
                  }
                  action={admin ? () => router.push("/import") : undefined}
                />
              )}
            </Collapsible>
          </View>

          {/* Rows after the first sit outside the tour target so it stays one row tall. */}
          <View
            onLayout={(e) => {
              containerY.current.rest = e.nativeEvent.layout.y;
            }}
            style={[{ marginTop: -16 }, desktop && listBox("bottom")]}
          >
            <Collapsible open={listOpen}>
              <FadeUp key={listKey}>
                {rows.slice(1, limit).map((segment) => (
                  <View
                    key={segment.id}
                    onLayout={(e) => {
                      rowY.current[segment.id] = {
                        container: "rest",
                        y: e.nativeEvent.layout.y,
                      };
                    }}
                  >
                    <SegmentRow
                      key={rowKey(segment.id)}
                      segment={segment}
                      kind={kind}
                      ties={ties}
                      desktop={desktop}
                      highlighted={outlined(segment.id)}
                      move={moveOf(segment)}
                      onMovePress={officialCombined ? undefined : openChanges}
                      moveBasis={officialCombined ? "compared with the official 50/50" : undefined}
                    />
                  </View>
                ))}
              </FadeUp>
              {rows.length > limit && (
                <Button
                  outline
                  label={`Show more (${rows.length - limit} left)`}
                  onPress={() => setLimit((n) => n + 20)}
                  style={{ marginTop: 12, marginHorizontal: 16 }}
                />
              )}
              {Boolean(status) && (
                <T
                  muted
                  size={12}
                  accessibilityLiveRegion="polite"
                  style={{ marginTop: 8, marginHorizontal: 16 }}
                >
                  {status}
                </T>
              )}
            </Collapsible>
          </View>
        </FocusFade>
      </Screen>

      <Sheet title={sheetTitle} visible={!!sheet} onClose={() => setSheet("")}>
        {sheet === "kind" && (
          <View>
            {kinds.map((item, i) => (
              <OptionRow
                key={item.key}
                label={item.label}
                description={item.description}
                selected={kind === item.key}
                divider={i > 0}
                onPress={() => chooseKind(item.key)}
              />
            ))}
            {changed.kind && (
              <ResetLink onPress={() => chooseKind("collisions")} />
            )}
          </View>
        )}
        {sheet === "ward" && (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {/* Wards 1–8 first; all wards together last, for reference. */}
              {([1, 2, 3, 4, 5, 6, 7, 8, "all"] as const).map((value) => {
                const active =
                  value === "all" ? allWards : !allWards && ward === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityLabel={
                      value === "all"
                        ? "All wards (for reference)"
                        : `Ward ${value}`
                    }
                    accessibilityState={{ selected: active }}
                    onPress={() => chooseWard(value)}
                    style={({ pressed }) => ({
                      minHeight: 48,
                      flexGrow: 1,
                      flexBasis: value === "all" ? "100%" : "30%",
                      paddingHorizontal: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 999,
                      backgroundColor: active ? c.primary : c.surface,
                      borderWidth: 1,
                      borderColor: active ? c.primaryOutline : c.controlsBorder,
                      opacity: pressed ? 0.75 : 1,
                      flexDirection: "row",
                      gap: 7,
                    })}
                  >
                    {value !== "all" && (
                      // The ward's color on the map.
                      <View
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 5,
                          backgroundColor: c.wardStrokes[value - 1],
                          borderWidth: 1,
                          borderColor: active ? c.onPrimary : c.border,
                        }}
                      />
                    )}
                    <T
                      size={14}
                      style={{
                        fontFamily: fonts.bold,
                        color: active ? c.onPrimary : c.ink,
                      }}
                    >
                      {value === "all"
                        ? "All wards (for reference)"
                        : `Ward ${value}`}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            {changed.ward && <ResetLink onPress={() => chooseWard(1)} />}
          </View>
        )}
        {sheet === "sort" && (
          <View style={{ gap: 6 }}>
            <T heading size={16}>
              Sort by
            </T>
            <View>
              {sortFields
                .filter((f) => f !== "combinedScore" || kind === "combined")
                .map((f, i) => (
                  <OptionRow
                    key={f}
                    label={sorts[f]}
                    selected={sort === f}
                    divider={i > 0}
                    onPress={() => {
                      clearFocus();
                      setSort(f);
                      setDirection(undefined);
                      setLimit(20);
                    }}
                  />
                ))}
            </View>
            <T heading size={16} style={{ marginTop: 10 }}>
              Order
            </T>
            <View>
              {directions.map((value, i) => (
                <OptionRow
                  key={value}
                  label={orderLabels[value]}
                  selected={order === value}
                  divider={i > 0}
                  onPress={() => {
                    clearFocus();
                    setDirection(value);
                    setLimit(20);
                  }}
                />
              ))}
            </View>
            <T heading size={16} style={{ marginTop: 10 }}>
              Labels
            </T>
            {/* Over capacity, Watch list and Room to spare pills, all
                together (saved on the device, default on). */}
            <View
              style={{
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <T size={14} style={{ flex: 1 }}>
                Show status labels
              </T>
              <Toggle
                accessibilityLabel="Show status labels"
                value={showStatus}
                onValueChange={(v) =>
                  useFlow.getState().set({ showStatusLabels: v })
                }
              />
            </View>
            <Button label="Done" onPress={() => setSheet("")} />
            {changed.sort && (
              <ResetLink
                onPress={() => {
                  setSort("rank");
                  setDirection(undefined);
                  setLimit(20);
                  setSheet("");
                }}
              />
            )}
          </View>
        )}
        {sheet === "download" && (
          <>
            <Button
              icon={FileText}
              label={busy ? "Preparing…" : "Download as PDF"}
              disabled={!result || busy || rows.length === 0}
              onPress={savePdf}
            />
            <T muted size={12}>
              The list as it’s showing: {summary}.
            </T>
            <T heading size={16} style={{ marginTop: 6 }}>
              Excel workbook
            </T>
            <T muted size={13}>
              One Excel workbook with the rankings, every segment, unmatched
              records and the run settings.
            </T>
            {!result && (
              <T>
                No analysis has been run yet. Add data to export computed
                rankings.
              </T>
            )}
            <Button
              outline
              label={`Export Ward ${ward}`}
              disabled={!result || busy}
              onPress={() => save(false)}
            />
            <Button
              outline
              label="Export all 8 wards"
              disabled={!result || busy}
              onPress={() => save(true)}
            />
            {allWards && (
              <Button
                outline
                label="Export the all-wards list (for reference)"
                disabled={!result || busy}
                onPress={() => save(false, true)}
              />
            )}
            {Boolean(status) && <T size={12}>{status}</T>}
          </>
        )}
      </Sheet>
    </View>
  );
}

/** A toolbar button: a label with ▾, or an icon; a dot when changed. */
function ToolButton({
  icon: Icon,
  label,
  accessibilityLabel,
  onPress,
  fill = false,
}: {
  icon?: LucideIcon;
  label?: string;
  accessibilityLabel: string;
  /** Unused: no dot marks a changed setting (the label says it). */
  changed?: boolean;
  onPress: () => void;
  /** Stretch to the parent's width (the phone dropdowns), label left, ▾ right. */
  fill?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        minWidth: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: fill ? "space-between" : "center",
        gap: 5,
        paddingHorizontal: label ? (fill ? 16 : 12) : 0,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: c.inputBorder,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {Icon && <Icon size={18} color={c.ink} />}
      {!!label && (
        <T size={13} style={{ fontFamily: fonts.bold }}>
          {label}
        </T>
      )}
      {!!label && !Icon && <ChevronDown size={16} color={c.muted} />}
    </Pressable>
  );
}

function ResetLink({ onPress }: { onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Reset"
      onPress={onPress}
      style={{
        minHeight: 44,
        justifyContent: "center",
        alignSelf: "flex-start",
      }}
    >
      <T size={14} style={{ color: c.primaryText, fontFamily: fonts.bold }}>
        Reset
      </T>
    </Pressable>
  );
}

function OptionRow({
  label,
  description,
  selected,
  divider,
  onPress,
}: {
  label: string;
  description?: string;
  selected: boolean;
  divider: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderTopWidth: divider ? 1 : 0,
        borderColor: c.divider,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {label}
        </T>
        {!!description && (
          <T muted size={12}>
            {description}
          </T>
        )}
      </View>
      {selected && <Check size={20} color={c.primaryText} />}
    </Pressable>
  );
}
