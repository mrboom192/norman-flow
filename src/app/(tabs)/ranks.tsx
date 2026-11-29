import { router } from "expo-router";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Download,
  FileText,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import {
  rankSegments,
  sortRankingRows,
  tiedRanks,
  type RankingSort,
  type SortDirection,
} from "../../analysis/rankings";
import { RankKind } from "../../analysis/types";
import { DatasetBanner } from "../../components/DatasetBanner";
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
  Screen,
  T,
} from "../../components/ui";
import { download, pdfType } from "../../services/download";
import { rankingsPdf } from "../../services/rankingsPdf";
import { describeDataset } from "../../services/dataset";
import { exportWorkbook } from "../../services/export";
import { useFlow } from "../../store/useFlow";
import { displayRoad } from "../../analysis/roads";
import { fonts, useTheme } from "../../theme";

const sorts: Record<RankingSort, string> = {
  rank: "Final rank",
  combinedScore: "Combined score",
  vc: "V/C ratio",
  collisions: "Collisions",
  maxVolume: "Traffic volume",
  lanes: "Lanes",
  road: "Road name",
};
const sortFields = Object.keys(sorts) as RankingSort[];
const directions = ["ascending", "descending"] as const;
const kinds: { key: RankKind; label: string; description: string }[] = [
  {
    key: "collisions",
    label: "Collisions",
    description: "Crashes on the segment",
  },
  {
    key: "vc",
    label: "V/C ratio",
    description: "Traffic volume ÷ LOS E capacity",
  },
  {
    key: "combined",
    label: "Combined",
    description: "V/C rank + collision rank",
  },
];

export default function Rankings() {
  const desktop = useDesktopLayout();
  const c = useTheme(),
    ward = useFlow((s) => s.ward),
    result = useFlow((s) => s.results);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const wardsTarget = useTourTarget("ranks-wards", scroll);
  const firstTarget = useTourTarget("ranks-first", scroll);
  const metricsTarget = useTourTarget("ranks-metrics", scroll);
  const sortTarget = useTourTarget("ranks-sort", scroll);
  const exportTarget = useTourTarget("ranks-export", scroll);
  const [kind, setKind] = useState<RankKind>("collisions"),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState<RankingSort>("rank"),
    [direction, setDirection] = useState<SortDirection>(),
    [limit, setLimit] = useState(20),
    [sheet, setSheet] = useState<"" | "sort" | "direction" | "export">(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [allWards, setAllWards] = useState(false),
    [highlight, setHighlight] = useState<{ id: string; key: number } | null>(
      null,
    ),
    [notice, setNotice] = useState(""),
    [handledFocus, setHandledFocus] = useState(0);
  // The map's "See its rank" asks to show one segment: pick a list that has it,
  // clear search and sort, and make sure its row is loaded.
  const rankFocus = useFlow((s) => s.rankFocus);
  if (rankFocus && rankFocus.key !== handledFocus && result) {
    setHandledFocus(rankFocus.key);
    setAllWards(false);
    setQuery("");
    setSort("rank");
    setDirection(undefined);
    const lists = result.wards[rankFocus.ward];
    const found = ([kind, "combined", "vc", "collisions"] as RankKind[]).find(
      (k) => lists?.[k].some((s) => s.id === rankFocus.id),
    );
    if (found) {
      const index = lists[found].findIndex((s) => s.id === rankFocus.id);
      setKind(found);
      setLimit(Math.max(20, Math.ceil((index + 1) / 20) * 20));
      setHighlight({ id: rankFocus.id, key: rankFocus.key });
      setNotice("");
    } else {
      const segment = result.segments.find((s) => s.id === rankFocus.id);
      setHighlight(null);
      setNotice(
        segment
          ? `${displayRoad(segment.road)}, segment ${segment.index}, isn’t ranked in Ward ${rankFocus.ward}${segment.preparedStatus ? ` (${segment.preparedStatus.replace(/^Not ranked - /, "")})` : ""}.`
          : "That segment isn’t in the loaded rankings.",
      );
    }
  }
  // Row positions, for scrolling to the highlighted row. The first row sits
  // in its own container (the tour target), the rest in a second one.
  const containerY = useRef({ first: 0, rest: 0 });
  // Offset of the content wrapper (below the header) in the scroll view.
  const contentY = useRef(0);
  // Sticky list header: pinned to the top while its list is scrolled past.
  const listHeaderH = useRef(0);
  const restBottom = useRef(0);
  const [pinned, setPinned] = useState(false);
  const onScroll = (y: number) => {
    const top = contentY.current + containerY.current.first;
    const end = contentY.current + restBottom.current - listHeaderH.current;
    const next = listOpen && listHeaderH.current > 0 && y > top && y < end;
    if (next !== pinned) setPinned(next);
  };
  const rowY = useRef<
    Record<string, { container: "first" | "rest"; y: number }>
  >({});
  useEffect(() => {
    if (!highlight) return;
    // Wait for the list to lay out at its new length before scrolling.
    const timer = setTimeout(() => {
      const row = rowY.current[highlight.id];
      if (row)
        scroll.current?.scrollTo({
          y: Math.max(
            0,
            contentY.current + containerY.current[row.container] + row.y - 140,
          ),
          animated: true,
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [highlight]);
  const clearFocus = () => {
    setHighlight(null);
    setNotice("");
  };
  const citywide = useMemo(
    () => rankSegments(result?.segments ?? []),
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
  const [filtersOpen, toggleFilters] = useSectionOpen("ranks.filters");
  const [listOpen, toggleList] = useSectionOpen(`ranks.list.${kind}`);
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
  // One-page PDF of the list as it's showing: tab, ward, search, sort and
  // the rows loaded on screen.
  async function savePdf() {
    if (!result) return;
    const { files, settings } = useFlow.getState();
    const dataset = describeDataset(result, files, settings);
    const scope = allWards ? "Citywide" : `Ward ${ward}`;
    const shown = rows.slice(0, limit);
    const view = [
      `Sorted by ${sorts[sort].toLowerCase()}, ${orderLabels[order].toLowerCase()}`,
      query ? `search “${query}”` : "",
      shown.length < rows.length
        ? `first ${shown.length} of ${rows.length} on screen`
        : "",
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
          dataset: dataset.viewing.replace(/^Viewing /, ""),
          view,
        }),
        `Norman-Flow-${kindInfo.label.replace(/[^A-Za-z]+/g, "-")}-${scope.replace(" ", "-")}.pdf`,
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
  return (
    <View style={{ flex: 1 }}>
      <Screen
        wide
        scrollRef={scroll}
        style={{ paddingHorizontal: desktop ? 8 : 0 }}
        onScroll={onScroll}
        overlay={
          pinned && (
            // The pinned copy: solid, with a thin border so rows don't show through.
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                backgroundColor: c.background,
                borderBottomWidth: 1,
                borderColor: c.border,
              }}
            >
              <View
                style={{
                  width: "100%",
                  maxWidth: desktopContentWidth,
                  alignSelf: "center",
                  paddingHorizontal: desktop ? 36 : 20,
                  paddingTop: 10,
                  paddingBottom: desktop ? 0 : 4,
                }}
              >
                {listHeaderToggle}
                {desktop && rows.length > 0 && <SegmentColumns />}
              </View>
            </View>
          )
        }
      >
        <HeaderBand bleed={0} top={20}>
          <Row style={{ paddingHorizontal: 20 }}>
            <T heading size={30}>
              Rankings
            </T>
            <View {...exportTarget}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Export rankings"
                accessibilityHint="Opens workbook export options"
                onPress={() => setSheet("export")}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: c.dataSurface,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Download size={20} color={c.ink} />
              </Pressable>
            </View>
          </Row>
        </HeaderBand>
        <FocusFade
          style={{ gap: 16 }}
          onLayout={(e) => {
            contentY.current = e.nativeEvent.layout.y;
          }}
        >
          <DatasetBanner style={{ paddingHorizontal: 20 }} />

          {/* All the list controls in one card, set apart from the list. */}
          <View
            {...wardsTarget}
            style={{
              marginHorizontal: 20,
              marginBottom: 8,
              padding: 14,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: c.controlsBorder,
              backgroundColor: c.controlsCard,
            }}
          >
            <SectionToggle
              open={filtersOpen}
              onToggle={toggleFilters}
              label="Filters and sort"
              style={{ marginVertical: -6 }}
            >
              <T heading size={17}>
                Filters & sort
              </T>
            </SectionToggle>
            <Collapsible open={filtersOpen}>
              <View style={{ gap: 14, paddingTop: 14 }}>
                <View
                  {...metricsTarget}
                  accessibilityRole="tablist"
                  accessibilityLabel="Ranking type"
                  style={{
                    flexDirection: "row",
                    padding: 4,
                    borderRadius: 24,
                    borderWidth: 1,
                    borderColor: c.controlsBorder,
                    backgroundColor: c.surface,
                  }}
                >
                  {kinds.map((item) => (
                    <Pressable
                      key={item.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: kind === item.key }}
                      onPress={() => {
                        if (kind === item.key) return;
                        clearFocus();
                        setKind(item.key);
                        if (sort === "combinedScore") setSort("rank");
                        setLimit(20);
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: 44,
                        paddingHorizontal: 4,
                        paddingVertical: 4,
                        borderRadius: 22,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor:
                          kind === item.key ? c.primary : c.surface,
                      }}
                    >
                      <T
                        size={14}
                        style={{
                          fontFamily: fonts.bold,
                          color: kind === item.key ? c.onPrimary : c.ink,
                          textAlign: "center",
                        }}
                      >
                        {item.label}
                      </T>
                    </Pressable>
                  ))}
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  // Scrolls edge to edge inside the card.
                  style={{ marginHorizontal: -14 }}
                  contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}
                  accessibilityLabel="Filter rankings by ward"
                >
                  {([1, 2, 3, 4, 5, 6, 7, 8, "all"] as const).map((value) => {
                    const active =
                      value === "all" ? allWards : !allWards && ward === value;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityLabel={
                          value === "all" ? "All wards" : `Ward ${value}`
                        }
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          clearFocus();
                          setAllWards(value === "all");
                          if (value !== "all")
                            useFlow.getState().set({ ward: value });
                          setLimit(20);
                        }}
                        style={({ pressed }) => ({
                          minHeight: 44,
                          paddingHorizontal: 18,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 999,
                          backgroundColor: active ? c.primary : c.surface,
                          borderWidth: 1,
                          borderColor: active ? c.primary : c.controlsBorder,
                          opacity: pressed ? 0.75 : 1,
                          flexDirection: "row",
                          gap: 7,
                        })}
                      >
                        {value !== "all" && (
                          // The ward's color on the map.
                          <View
                            style={{
                              width: 9,
                              height: 9,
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
                            color: active ? c.onPrimary : c.muted,
                          }}
                        >
                          {value === "all" ? "Citywide" : `Ward ${value}`}
                        </T>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View
                  {...sortTarget}
                  style={{
                    gap: 12,
                    ...(desktop && { flexDirection: "row" }),
                  }}
                >
                  <Row style={{ gap: 10, ...(desktop && { width: 390 }) }}>
                    <Dropdown
                      icon={ArrowUpDown}
                      label={sorts[sort]}
                      accessibilityLabel={`Sort by ${sorts[sort]}`}
                      onPress={() => setSheet("sort")}
                    />
                    <Dropdown
                      label={orderLabels[order]}
                      accessibilityLabel={`Sort order: ${orderLabels[order]}`}
                      onPress={() => setSheet("direction")}
                    />
                  </Row>
                  <Input
                    search
                    placeholder="Search roads"
                    value={query}
                    onChangeText={setQuery}
                    style={desktop ? { flex: 1 } : undefined}
                  />
                </View>
                {result && rows.length > 0 && (
                  <Button
                    outline
                    icon={FileText}
                    label="Download as PDF"
                    disabled={busy}
                    onPress={savePdf}
                    style={{
                      alignSelf: "flex-start",
                      backgroundColor: c.surface,
                      borderColor: c.controlsBorder,
                    }}
                  />
                )}
              </View>
            </Collapsible>
          </View>
          {kind === "vc" && (
            <View style={{ paddingHorizontal: 20 }}>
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
            style={{ paddingHorizontal: 20 }}
          >
            <View
              onLayout={(e) => {
                listHeaderH.current = e.nativeEvent.layout.height;
              }}
            >
              {listHeaderToggle}
            </View>
            <Collapsible open={listOpen}>
              {!!notice && (
                <T
                  size={13}
                  accessibilityLiveRegion="polite"
                  style={{
                    padding: 12,
                    marginBottom: 6,
                    borderRadius: 14,
                    color: c.primaryDeep,
                    backgroundColor: c.chipTint,
                  }}
                >
                  {notice}
                </T>
              )}
              {desktop && rows.length > 0 && <SegmentColumns />}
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
                      highlighted={highlight?.id === rows[0].id}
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
                  action={() => router.push("/import")}
                />
              )}
            </Collapsible>
          </View>

          {/* Rows after the first sit outside the tour target so it stays one row tall. */}
          <View
            onLayout={(e) => {
              containerY.current.rest = e.nativeEvent.layout.y;
              restBottom.current =
                e.nativeEvent.layout.y + e.nativeEvent.layout.height;
            }}
            style={{ paddingHorizontal: 20, marginTop: -16 }}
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
                      highlighted={highlight?.id === segment.id}
                    />
                  </View>
                ))}
              </FadeUp>
              {rows.length > limit && (
                <Button
                  outline
                  label={`Show more (${rows.length - limit} left)`}
                  onPress={() => setLimit((n) => n + 20)}
                  style={{ marginTop: 8 }}
                />
              )}
              {Boolean(status) && (
                <T
                  muted
                  size={12}
                  accessibilityLiveRegion="polite"
                  style={{ marginTop: 8 }}
                >
                  {status}
                </T>
              )}
            </Collapsible>
          </View>
        </FocusFade>
      </Screen>

      <Sheet
        title={
          sheet === "sort"
            ? "Sort by"
            : sheet === "direction"
              ? "Sort order"
              : "Export rankings"
        }
        visible={!!sheet}
        onClose={() => setSheet("")}
      >
        {sheet === "sort" ? (
          <View>
            {sortFields
              .filter((s) => s !== "combinedScore" || kind === "combined")
              .map((s, i) => (
                <OptionRow
                  key={s}
                  label={sorts[s]}
                  selected={sort === s}
                  divider={i > 0}
                  onPress={() => {
                    clearFocus();
                    setSort(s);
                    setLimit(20);
                    setSheet("");
                  }}
                />
              ))}
          </View>
        ) : sheet === "direction" ? (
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
                  setSheet("");
                }}
              />
            ))}
          </View>
        ) : (
          <>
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
              label={busy ? "Preparing workbook…" : `Export Ward ${ward}`}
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
                label="Export citywide rankings"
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

function Dropdown({
  icon: Icon,
  label,
  accessibilityLabel,
  onPress,
}: {
  icon?: LucideIcon;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens ranking options"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {Icon && <Icon size={17} color={c.muted} />}
      <T
        size={13}

        style={{ flex: 1, fontFamily: fonts.bold }}
      >
        {label}
      </T>
      <ChevronDown size={16} color={c.muted} />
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
