// /landing: the City of Norman's 24 ranked lists (8 wards × V/C, collisions,
// combined), as in "Norman Ward Rankings (24 Lists).xlsx", with "Try your own
// numbers" (edit, re-rank, revert), downloads and print. Its own page: no tab
// bar, sidebar, tours, chatbot, sign-in or install banner (see the root
// layout), its own light/dark switch, and edits that stay in this browser.
// Ranking uses the app's own rules (src/analysis/landing.ts → rankSegments).
import { router } from "expo-router";
import {
  Download,
  FileSpreadsheet,
  Moon,
  Pencil,
  Printer,
  RotateCcw,
  Sun,
  Undo2,
  Upload,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import capacityTable from "../config/capacity.json";
import {
  applyOverrides,
  checkValue,
  citySegments,
  type EditField,
  type LandingRow,
  type LandingSegment,
  landingData,
  listKinds,
  listLabels,
  listsCsv,
  listTitles,
  type Overrides,
  rankAll,
  rankField,
  rankMoves,
  readTemplate,
  segmentText,
  type SortKey,
  sortRows,
  templateCsv,
  tiedIn,
  wardNumbers,
} from "../analysis/landing";
import type { RankKind } from "../analysis/types";
import { displayRoad } from "../analysis/roads";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { capacityStatus, StatusPill } from "../components/decor";
import { useDesktopLayout } from "../components/desktopLayout";
import { RankShield } from "../components/RankShield";
import { safeTop } from "../components/safeTop";
import { Button, cardStyle, Input, Logo, OnHeader, T } from "../components/ui";
import { download } from "../services/download";
import {
  emptyEdits,
  type LandingEdits,
  loadEdits,
  pushEdit,
  saveEdits,
  undoEdit,
} from "../services/landingEdits";
import { fonts, ThemeOverride, useTheme } from "../theme";
import { linggo } from "../theme/palette";

const darkKey = "nf-landing-dark";
const csvType = { mimeType: "text/csv", UTI: "public.comma-separated-values-text" };
const dataDate = new Date(`${landingData.dataDate}T12:00:00`).toLocaleDateString(
  "en-US",
  { month: "short", day: "numeric", year: "numeric" },
);
const editsBanner =
  "You’re viewing your own edits, not the City’s data. Reset to City data anytime.";

/** Lane types and their LOS E capacities (the ACOG table the app uses). */
const laneOptions: { label: string; capacity: number }[] = [
  ...Object.entries(capacityTable as Record<string, { e?: number }>)
    .filter(([k, v]) => v.e && !/one-way|expressway/.test(k))
    .map(([label, v]) => ({ label, capacity: v.e! })),
  ...[1, 2, 3].map((lanes) => ({
    label: `One-way, ${lanes} lane${lanes > 1 ? "s" : ""}`,
    capacity:
      (capacityTable as Record<string, { e: number }>)["one-way per lane"].e * lanes,
  })),
];

export default function Landing() {
  const system = useColorScheme();
  const [dark, setDark] = useState<boolean | null>(null);
  // Read after the first render (the server render has no browser storage).
  useEffect(() => {
    const timer = setTimeout(() => {
      const saved = window.localStorage?.getItem(darkKey);
      setDark(saved ? saved === "1" : system === "dark");
    }, 0);
    return () => clearTimeout(timer);
  }, [system]);
  const isDark = dark ?? false;
  const toggleDark = () => {
    window.localStorage?.setItem(darkKey, isDark ? "0" : "1");
    setDark(!isDark);
  };
  return (
    <ThemeOverride.Provider
      value={{ primary: linggo.navy, dark: isDark, colorblind: false }}
    >
      <LandingPage dark={isDark} onToggleDark={toggleDark} />
    </ThemeOverride.Provider>
  );
}

type ListView = RankKind | "all";

function LandingPage({
  dark,
  onToggleDark,
}: {
  dark: boolean;
  onToggleDark: () => void;
}) {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const insets = useSafeAreaInsets();
  const [ward, setWard] = useState(1);
  const [view, setView] = useState<ListView>("vc");
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({
    key: "rank",
    ascending: true,
  });
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<LandingEdits>(emptyEdits);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(
    null,
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setEdits(loadEdits()), 0);
    return () => clearTimeout(timer);
  }, []);
  const update = (next: LandingEdits) => {
    setEdits(next);
    saveEdits(next);
  };
  const edited = Object.keys(edits.overrides).length > 0;

  const city = useMemo(() => rankAll(citySegments), []);
  const segments = useMemo(
    () => applyOverrides(citySegments, edits.overrides),
    [edits.overrides],
  );
  const lists = useMemo(() => rankAll(segments), [segments]);
  const moves = useMemo(
    () => (edited ? rankMoves(city, lists) : {}),
    [city, lists, edited],
  );
  const cityById = useMemo(
    () => new Map(citySegments.map((s) => [s.id, s])),
    [],
  );

  const setValue = (id: string, field: EditField, value: number | undefined) => {
    const current = { ...edits.overrides[id] };
    if (value === undefined || value === cityById.get(id)?.[field])
      delete current[field];
    else current[field] = value;
    update(pushEdit(edits, { ...edits.overrides, [id]: current }));
  };
  const applyChanges = (changes: Overrides) => {
    const next = { ...edits.overrides };
    for (const [id, values] of Object.entries(changes)) {
      const merged = { ...next[id], ...values };
      // A value back at the City's number isn't an edit.
      for (const f of Object.keys(merged) as EditField[])
        if (merged[f] === cityById.get(id)?.[f]) delete merged[f];
      next[id] = merged;
    }
    update(pushEdit(edits, next));
  };

  // Print: the current ward's three lists, nothing else.
  useEffect(() => {
    if (!printing || Platform.OS !== "web") return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const timer = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);
  usePrintStyles();

  // The spreadsheet tools load only when a download is asked for.
  const downloadExcel = async () => {
    const [XLSX, { listsWorkbook }] = await Promise.all([
      import("xlsx"),
      import("../analysis/landing"),
    ]);
    const book = listsWorkbook(XLSX, lists, edited);
    const bytes = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    await download(
      new Uint8Array(bytes),
      `Norman Ward Rankings (24 Lists)${edited ? " - Edited version" : ""}.xlsx`,
    );
  };
  const downloadCsv = () =>
    download(
      new TextEncoder().encode(listsCsv(lists, edited)),
      `Norman Ward Rankings (24 Lists)${edited ? " - Edited version" : ""}.csv`,
      csvType,
    );

  const pad = desktop ? 32 : 16;
  const width = desktop ? 1080 : undefined;
  const shown: RankKind[] = printing || view === "all" ? listKinds : [view];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        testID="landing"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}
      >
        <Hero dark={dark} onToggleDark={onToggleDark} pad={pad} width={width} desktop={desktop} />
        <View
          style={{
            width: "100%",
            maxWidth: width,
            alignSelf: "center",
            paddingHorizontal: pad,
            paddingTop: 20,
            gap: 20,
          }}
        >
          {edited && (
            <View
              testID="landing-edits-banner"
              accessibilityRole="alert"
              {...noPrint}
              style={{
                flexDirection: desktop ? "row" : "column",
                alignItems: desktop ? "center" : "stretch",
                gap: 10,
                padding: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: c.noticeBorder,
                backgroundColor: c.noticeFill,
              }}
            >
              <T size={14} style={{ flex: 1, color: c.onNotice, fontFamily: fonts.medium }}>
                {editsBanner}
              </T>
              <Button
                label="Reset to City data"
                icon={RotateCcw}
                outline
                onPress={() => setConfirmReset(true)}
              />
            </View>
          )}

          <View
            {...noPrint}
            style={[cardStyle(c), { padding: desktop ? 20 : 16, gap: 14 }]}
          >
            <Picker
              label="Ward"
              testID="landing-wards"
              options={wardNumbers.map((w) => ({
                key: String(w),
                label: desktop ? `Ward ${w}` : String(w),
                a11y: `Ward ${w}`,
              }))}
              value={String(ward)}
              onChange={(k) => setWard(Number(k))}
              grid={!desktop}
            />
            <Picker
              label="List"
              testID="landing-lists"
              options={[
                ...listKinds.map((k) => ({
                  key: k,
                  label: desktop ? listLabels[k] : k === "vc" ? "V/C ratio" : listLabels[k],
                  a11y: listLabels[k],
                })),
                { key: "all", label: "All 3 lists", a11y: "All 3 lists" },
              ]}
              value={view}
              onChange={(k) => {
                setView(k as ListView);
                setSort({ key: "rank", ascending: true });
              }}
              grid={!desktop}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Button
                label={editing ? "Done editing" : "Try your own numbers"}
                icon={Pencil}
                outline={!editing}
                onPress={() => setEditing((e) => !e)}
              />
              <Button label="Excel (.xlsx)" icon={FileSpreadsheet} outline onPress={downloadExcel} />
              <Button label="CSV" icon={Download} outline onPress={downloadCsv} />
              {Platform.OS === "web" && (
                <Button
                  label="Print / Save as PDF"
                  icon={Printer}
                  outline
                  onPress={() => setPrinting(true)}
                />
              )}
            </View>
          </View>

          {editing && (
            <EditPanel
              edits={edits}
              segments={segments}
              ward={ward}
              onUpdate={update}
              onApply={applyChanges}
              onSetValue={setValue}
              onReset={() => setConfirmReset(true)}
              message={message}
              onMessage={setMessage}
            />
          )}

          <View style={{ gap: 20 }}>
            <View style={{ gap: 4 }}>
              <T heading size={24} accessibilityRole="header" testID="landing-ward-title">
                {`Ward ${ward}: Ranked Lists`}
              </T>
              <T size={13} muted>
                {`${lists[ward].vc.length} ranked segments · City of Norman FY26 traffic counts · police-recorded collisions 2016–2026 · ties share a rank`}
              </T>
              {edited && (
                <T size={13} style={{ color: c.dangerText, fontFamily: fonts.bold }}>
                  Edited version
                </T>
              )}
            </View>
            {shown.map((kind, i) => (
              <ListTable
                key={kind}
                number={listKinds.indexOf(kind) + 1}
                kind={kind}
                ward={ward}
                first={i === 0}
                rows={
                  view === kind && !printing
                    ? sortRows(lists[ward][kind], kind, sort.key, sort.ascending)
                    : lists[ward][kind]
                }
                ties={tiedIn(lists[ward][kind], kind)}
                sort={view === kind && !printing ? sort : undefined}
                onSort={(key) =>
                  setSort((s) =>
                    s.key === key
                      ? { key, ascending: !s.ascending }
                      : {
                          key,
                          ascending: key === "rank" || key === "road" || key === "segment",
                        },
                  )
                }
                moves={moves}
                editing={editing && !printing}
                overrides={edits.overrides}
                cityById={cityById}
                onSetValue={setValue}
                onError={(text) => setMessage({ text, error: true })}
                desktop={desktop}
              />
            ))}
          </View>

          <Cta desktop={desktop} />
          <Footer />
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={confirmReset}
        title="Reset to City data?"
        body="All your edits will be removed and the City’s numbers come back. Saved versions are kept."
        onDismiss={() => setConfirmReset(false)}
        actions={[
          { label: "Cancel", onPress: () => setConfirmReset(false), tone: "cancel" },
          {
            label: "Reset",
            tone: "destructive",
            onPress: () => {
              setConfirmReset(false);
              update(pushEdit(edits, {}));
              setMessage({ text: "Back to the City’s data." });
            },
          },
        ]}
      />
    </View>
  );
}

const noPrint = { dataSet: { noprint: "1" } } as object;

/** Print CSS: only the lists, at full length. */
function usePrintStyles() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const style = document.createElement("style");
    style.textContent = `@media print {
  html, body, #root, #root div { overflow: visible !important; height: auto !important; max-height: none !important; }
  [data-noprint], #nf-status { display: none !important; }
  @page { margin: 14mm; }
}`;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
}

function Hero({
  dark,
  onToggleDark,
  pad,
  width,
  desktop,
}: {
  dark: boolean;
  onToggleDark: () => void;
  pad: number;
  width?: number;
  desktop: boolean;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <OnHeader.Provider value>
      <View
        style={{
          backgroundColor: c.header,
          paddingTop: safeTop(insets.top) as number,
          paddingHorizontal: pad,
          paddingBottom: desktop ? 36 : 24,
        }}
      >
        <View style={{ width: "100%", maxWidth: width, alignSelf: "center", gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 14 }}>
            <Logo size={34} />
            <T heading size={19} style={{ flex: 1 }}>
              Norman Flow
            </T>
            <Pressable
              {...noPrint}
              testID="landing-dark"
              accessibilityRole="switch"
              accessibilityState={{ checked: dark }}
              accessibilityLabel="Dark mode"
              onPress={onToggleDark}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "rgba(255,255,255,0.14)",
              }}
            >
              {dark ? <Sun size={20} color={c.onHeader} /> : <Moon size={20} color={c.onHeader} />}
            </Pressable>
          </View>
          <View style={{ gap: 6, maxWidth: 760 }}>
            <T heading size={desktop ? 34 : 26} accessibilityRole="header">
              City of Norman: Ranked Road Segments by Ward
            </T>
            <T size={15} style={{ color: c.onHeaderMuted }}>
              FY26 traffic counts · police-recorded collisions 2016–2026
            </T>
          </View>
          <CtaButton desktop={desktop} testID="landing-cta-top" />
        </View>
      </View>
    </OnHeader.Provider>
  );
}

/** "Explore in the Norman Flow app →" and "See the map, road details and more." */
function CtaButton({ desktop, testID }: { desktop: boolean; testID: string }) {
  const c = useTheme();
  return (
    <View
      {...noPrint}
      style={{
        flexDirection: desktop ? "row" : "column",
        alignItems: desktop ? "center" : "stretch",
        gap: 10,
      }}
    >
      <Pressable
        testID={testID}
        accessibilityRole="link"
        {...({ href: "/" } as object)}
        onPress={(e) => {
          (e as unknown as { preventDefault?: () => void }).preventDefault?.();
          router.replace("/");
        }}
        style={({ pressed }) => ({
          minHeight: 52,
          paddingHorizontal: 22,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.primary,
          borderWidth: 2,
          borderColor: c.onHeader,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <T size={16} style={{ color: c.onPrimary, fontFamily: fonts.bold }}>
          Explore in the Norman Flow app →
        </T>
      </Pressable>
      <T size={14} style={{ color: c.onHeaderMuted }}>
        See the map, road details and more.
      </T>
    </View>
  );
}

function Picker({
  label,
  options,
  value,
  onChange,
  grid,
  testID,
}: {
  label: string;
  options: { key: string; label: string; a11y: string }[];
  value: string;
  onChange: (key: string) => void;
  grid: boolean;
  testID: string;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 6 }} testID={testID}>
      <T size={13} muted>
        {label}
      </T>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
      >
        {options.map((o) => {
          const on = o.key === value;
          return (
            <Pressable
              key={o.key}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.a11y}
              onPress={() => onChange(o.key)}
              style={{
                minHeight: 44,
                minWidth: 44,
                flexGrow: grid ? 1 : 0,
                flexBasis: grid ? (options.length > 4 ? "22%" : "45%") : undefined,
                paddingHorizontal: 14,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: on ? c.primaryOutline : c.border,
                backgroundColor: on ? c.primary : c.surface,
              }}
            >
              <T size={14} style={{ fontFamily: fonts.bold, color: on ? c.onPrimary : c.ink }}>
                {o.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type Column = {
  key: SortKey;
  label: string;
  width: number;
  flex?: boolean;
  right?: boolean;
  field?: EditField;
};
const nameColumns: Column[] = [
  { key: "rank", label: "Rank", width: 84 },
  { key: "road", label: "Road", width: 140, flex: true },
  { key: "segment", label: "Segment (from → to)", width: 210, flex: true },
];
const columns: Record<RankKind, Column[]> = {
  vc: [
    ...nameColumns,
    { key: "vc", label: "V/C", width: 160, right: true },
    { key: "volume", label: "Daily volume", width: 120, right: true, field: "volume" },
    { key: "capacity", label: "LOS E capacity", width: 130, right: true, field: "capacity" },
    { key: "miles", label: "Miles", width: 64, right: true },
  ],
  collisions: [
    ...nameColumns,
    { key: "collisions", label: "Collisions", width: 120, right: true, field: "collisions" },
    { key: "miles", label: "Miles", width: 64, right: true },
  ],
  combined: [
    ...nameColumns,
    { key: "vcRank", label: "V/C rank", width: 90, right: true },
    { key: "collisionRank", label: "Collision rank", width: 110, right: true },
    { key: "score", label: "Combined score", width: 120, right: true },
  ],
};
const fieldLabel: Record<EditField, string> = {
  volume: "Daily volume",
  capacity: "LOS E capacity",
  collisions: "Collisions",
};
const rowValue = (r: LandingRow, field: EditField) =>
  field === "volume" ? r.maxVolume : field === "collisions" ? (r.collisions ?? undefined) : r.capacity;
const n = (x: number | undefined | null) =>
  x == null ? "N/A" : Math.round(x).toLocaleString("en-US");

function ListTable({
  number,
  kind,
  ward,
  first,
  rows,
  ties,
  sort,
  onSort,
  moves,
  editing,
  overrides,
  cityById,
  onSetValue,
  onError,
  desktop,
}: {
  number: number;
  kind: RankKind;
  ward: number;
  first: boolean;
  rows: LandingRow[];
  ties: Set<number>;
  sort?: { key: SortKey; ascending: boolean };
  onSort: (key: SortKey) => void;
  moves: Record<string, number | "new">;
  editing: boolean;
  overrides: Overrides;
  cityById: Map<string, LandingSegment>;
  onSetValue: (id: string, field: EditField, value: number | undefined) => void;
  onError: (text: string) => void;
  desktop: boolean;
}) {
  const c = useTheme();
  const cols = columns[kind];
  const cell = (col: Column) => ({
    width: desktop && col.flex ? undefined : col.width,
    flex: desktop && col.flex ? 1 : undefined,
    minWidth: col.flex ? col.width : undefined,
    paddingHorizontal: 8,
    alignItems: col.right ? ("flex-end" as const) : ("flex-start" as const),
  });
  const table = (
    <View>
      <View style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: c.border }}>
        {cols.map((col) => {
          const active = sort?.key === col.key;
          return (
            <Pressable
              key={col.key}
              testID={`sort-${kind}-${col.key}`}
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${col.label}${active ? (sort!.ascending ? ", ascending" : ", descending") : ""}`}
              onPress={() => onSort(col.key)}
              disabled={!sort}
              style={[cell(col), { minHeight: 44, justifyContent: "center" }]}
            >
              <T
                size={12}
                style={{ fontFamily: fonts.bold, color: active ? c.primaryText : c.muted }}
              >
                {`${col.label}${active && col.key !== "rank" ? (sort!.ascending ? " ↑" : " ↓") : active && !sort!.ascending ? " ↓" : ""}`}
              </T>
            </Pressable>
          );
        })}
      </View>
      {rows.map((r) => {
        const rank = r[rankField[kind]];
        const move = moves[`${ward}|${kind}|${r.id}`];
        return (
          <View
            key={r.id}
            testID={`row-${kind}-${r.id}`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 8,
              borderBottomWidth: 1,
              borderColor: c.divider,
            }}
          >
            {cols.map((col) => (
              <View key={col.key} style={cell(col)}>
                {col.key === "rank" ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <RankShield
                      rank={rank}
                      tied={rank !== undefined && ties.has(rank)}
                      width={32}
                    />
                    {move !== undefined && (
                      <T
                        size={12}
                        testID={`move-${kind}-${r.id}`}
                        accessibilityLabel={
                          move === "new"
                            ? "Newly ranked"
                            : move > 0
                              ? `Up ${move} from the City’s list`
                              : `Down ${-move} from the City’s list`
                        }
                        style={{
                          fontFamily: fonts.bold,
                          color: move === "new" || move > 0 ? c.successText : c.dangerText,
                        }}
                      >
                        {move === "new" ? "New" : move > 0 ? `↑${move}` : `↓${-move}`}
                      </T>
                    )}
                  </View>
                ) : col.key === "road" ? (
                  <T size={14} style={{ fontFamily: fonts.bold }}>
                    {displayRoad(r.road)}
                  </T>
                ) : col.key === "segment" ? (
                  <T size={13} muted>
                    {segmentText(r)}
                  </T>
                ) : col.key === "vc" ? (
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <T size={15} style={{ fontFamily: fonts.number }}>
                      {r.vc == null ? "N/A" : r.vc.toFixed(3)}
                    </T>
                    {r.vc != null && (
                      <StatusPill vc={r.vc} status={capacityStatus(r.vc, 0.8)} size={10} />
                    )}
                  </View>
                ) : col.field ? (
                  <ValueCell
                    row={r}
                    field={col.field}
                    editing={editing}
                    changed={overrides[r.id]?.[col.field] !== undefined}
                    cityValue={cityById.get(r.id)?.[col.field]}
                    onSet={(v) => onSetValue(r.id, col.field!, v)}
                    onError={onError}
                  />
                ) : col.key === "miles" ? (
                  <T size={14}>{r.miles == null ? "N/A" : String(r.miles)}</T>
                ) : (
                  <T size={15} style={{ fontFamily: fonts.number }}>
                    {String(
                      (col.key === "vcRank"
                        ? r.vcRank
                        : col.key === "collisionRank"
                          ? r.collisionRank
                          : r.combinedScore) ?? "N/A",
                    )}
                  </T>
                )}
              </View>
            ))}
          </View>
        );
      })}
      {!rows.length && (
        <T size={14} muted style={{ paddingVertical: 12 }}>
          No ranked segments in this list.
        </T>
      )}
    </View>
  );
  // Phones: one stacked row per segment (no sideways scrolling): the road
  // and segment, the list's number on the right, the other values below,
  // and the edit fields under them in Edit mode. Sorting is a row of chips.
  const moveLabel = (move: number | "new") =>
    move === "new" ? "New" : move > 0 ? `↑${move}` : `↓${-move}`;
  const phone = (
    <View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingBottom: 6 }}>
        {cols
          .filter((col) => col.key !== "segment")
          .map((col) => {
            const active = sort?.key === col.key;
            return (
              <Pressable
                key={col.key}
                testID={`sort-${kind}-${col.key}`}
                accessibilityRole="button"
                accessibilityLabel={`Sort by ${col.label}${active ? (sort!.ascending ? ", ascending" : ", descending") : ""}`}
                onPress={() => onSort(col.key)}
                disabled={!sort}
                style={{
                  minHeight: 36,
                  paddingHorizontal: 10,
                  borderRadius: 999,
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: active ? c.primaryOutline : c.border,
                  backgroundColor: active ? c.primaryTint : c.surface,
                }}
                hitSlop={4}
              >
                <T size={12} style={{ fontFamily: fonts.bold, color: active ? c.primaryText : c.muted }}>
                  {`${col.label}${active && (col.key !== "rank" || !sort!.ascending) ? (sort!.ascending ? " ↑" : " ↓") : ""}`}
                </T>
              </Pressable>
            );
          })}
      </View>
      {rows.map((r) => {
        const rank = r[rankField[kind]];
        const move = moves[`${ward}|${kind}|${r.id}`];
        const fields = cols.filter((col) => col.field).map((col) => col.field!);
        const details =
          kind === "vc"
            ? `${n(r.maxVolume)} a day · capacity ${n(r.capacity)} · ${r.miles ?? "N/A"} mi`
            : kind === "collisions"
              ? `${r.miles ?? "N/A"} mi`
              : `V/C #${r.vcRank} + collisions #${r.collisionRank}`;
        return (
          <View
            key={r.id}
            testID={`row-${kind}-${r.id}`}
            style={{ paddingVertical: 10, borderTopWidth: 1, borderColor: c.divider, gap: 8 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ alignItems: "center", width: 40, gap: 2 }}>
                <RankShield rank={rank} tied={rank !== undefined && ties.has(rank)} width={32} />
                {move !== undefined && (
                  <T
                    size={11}
                    testID={`move-${kind}-${r.id}`}
                    style={{
                      fontFamily: fonts.bold,
                      color: move === "new" || move > 0 ? c.successText : c.dangerText,
                    }}
                  >
                    {moveLabel(move)}
                  </T>
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} style={{ fontFamily: fonts.bold }}>
                  {displayRoad(r.road)}
                </T>
                <T size={13} muted>
                  {segmentText(r)}
                </T>
                <T size={12} muted>
                  {details}
                </T>
              </View>
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                {kind === "vc" ? (
                  <>
                    <T size={17} style={{ fontFamily: fonts.number }}>
                      {r.vc == null ? "N/A" : r.vc.toFixed(3)}
                    </T>
                    {r.vc != null && (
                      <StatusPill vc={r.vc} status={capacityStatus(r.vc, 0.8)} size={10} />
                    )}
                  </>
                ) : (
                  <>
                    <T size={17} style={{ fontFamily: fonts.number }}>
                      {n(kind === "collisions" ? r.collisions : r.combinedScore)}
                    </T>
                    <T size={11} muted>
                      {kind === "collisions" ? "collisions" : "score"}
                    </T>
                  </>
                )}
              </View>
            </View>
            {(editing || fields.some((f) => overrides[r.id]?.[f] !== undefined)) && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, paddingLeft: 50 }}>
                {fields.map((f) => (
                  <View key={f} style={{ gap: 2 }}>
                    <T size={11} muted>
                      {fieldLabel[f]}
                    </T>
                    <ValueCell
                      row={r}
                      field={f}
                      editing={editing}
                      changed={overrides[r.id]?.[f] !== undefined}
                      cityValue={cityById.get(r.id)?.[f]}
                      onSet={(v) => onSetValue(r.id, f, v)}
                      onError={onError}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
      {!rows.length && (
        <T size={14} muted style={{ paddingVertical: 12 }}>
          No ranked segments in this list.
        </T>
      )}
    </View>
  );
  return (
    <View
      style={[
        cardStyle(c),
        { padding: desktop ? 20 : 14, gap: 8 },
        // Stacked lists each start a new printed page after the first.
        !first && ({ breakBefore: "page" } as object),
      ]}
    >
      <T heading size={18} testID={`landing-list-${kind}`}>
        {`${number}. ${listTitles[kind]}`}
      </T>
      {desktop ? table : phone}
    </View>
  );
}

/** A number cell: plain, or an input in Edit mode. Changed cells are tinted with a reset. */
function ValueCell({
  row,
  field,
  editing,
  changed,
  cityValue,
  onSet,
  onError,
}: {
  row: LandingRow;
  field: EditField;
  editing: boolean;
  changed: boolean;
  cityValue: number | undefined;
  onSet: (value: number | undefined) => void;
  onError: (text: string) => void;
}) {
  const c = useTheme();
  const value = rowValue(row, field);
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? "" : String(value));
  const commit = () => {
    if (text === null) return;
    const checked = checkValue(field, text);
    setText(null);
    if ("error" in checked) {
      onError(`${displayRoad(row.road)} (${segmentText(row)}): ${checked.error}`);
      return;
    }
    if (checked.value !== value) onSet(checked.value);
  };
  return (
    <View
      testID={changed ? `changed-${field}-${row.id}` : undefined}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: changed ? 6 : 0,
        paddingVertical: changed ? 2 : 0,
        borderRadius: 8,
        backgroundColor: changed ? c.pillWatch : "transparent",
      }}
    >
      {editing ? (
        <TextInput
          testID={`edit-${field}-${row.id}`}
          accessibilityLabel={`${fieldLabel[field]} for ${displayRoad(row.road)}, ${segmentText(row)}`}
          value={shown}
          onChangeText={setText}
          onBlur={commit}
          onSubmitEditing={commit}
          inputMode="numeric"
          style={{
            width: 88,
            minHeight: 36,
            paddingHorizontal: 8,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: c.inputBorder,
            backgroundColor: c.surface,
            color: c.ink,
            textAlign: "right",
            fontSize: 16,
          }}
        />
      ) : (
        <T size={15} style={{ fontFamily: fonts.number, color: changed ? c.onPillWatch : c.ink }}>
          {n(value)}
        </T>
      )}
      {changed && (
        <Pressable
          testID={`reset-${field}-${row.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Reset to the City’s value, ${n(cityValue)}`}
          onPress={() => onSet(undefined)}
          hitSlop={10}
          style={{ padding: 4 }}
        >
          <RotateCcw size={14} color={c.onPillWatch} />
        </Pressable>
      )}
    </View>
  );
}

function EditPanel({
  edits,
  segments,
  ward,
  onUpdate,
  onApply,
  onSetValue,
  onReset,
  message,
  onMessage,
}: {
  edits: LandingEdits;
  segments: LandingSegment[];
  ward: number;
  onUpdate: (e: LandingEdits) => void;
  onApply: (changes: Overrides) => void;
  onSetValue: (id: string, field: EditField, value: number | undefined) => void;
  onReset: () => void;
  message: { text: string; error?: boolean } | null;
  onMessage: (m: { text: string; error?: boolean } | null) => void;
}) {
  const c = useTheme();
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string>();
  const [count, setCount] = useState("");
  const [crashes, setCrashes] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const label = (s: LandingSegment) => `${displayRoad(s.road)} · ${segmentText(s)}`;
  const matches =
    query.trim() && !picked
      ? segments
          .filter((s) => s.wards.includes(ward))
          .filter((s) => label(s).toLowerCase().includes(query.trim().toLowerCase()))
          .slice(0, 6)
      : [];
  const segment = segments.find((s) => s.id === picked);

  const addCount = () => {
    if (!segment) return;
    const checked = checkValue("volume", count);
    if ("error" in checked) return onMessage({ text: checked.error, error: true });
    if (!segment.capacity)
      return onMessage({
        text: "Pick a lane type first, so the segment has a capacity.",
        error: true,
      });
    setCount("");
    // The highest count is used (City rule).
    if (segment.volume !== undefined && checked.value <= segment.volume)
      return onMessage({
        text: `${n(checked.value)} isn’t higher than the highest count (${n(segment.volume)}), which stays.`,
      });
    onApply({ [segment.id]: { volume: checked.value } });
    onMessage({ text: `New highest count for ${label(segment)}: ${n(checked.value)}. Lists re-ranked.` });
  };
  const addCrashes = () => {
    if (!segment) return;
    const checked = checkValue("collisions", crashes);
    if ("error" in checked) return onMessage({ text: checked.error, error: true });
    const total = (segment.collisions ?? 0) + checked.value;
    const limit = checkValue("collisions", String(total));
    if ("error" in limit) return onMessage({ text: limit.error, error: true });
    setCrashes("");
    onApply({ [segment.id]: { collisions: total } });
    onMessage({
      text: `${label(segment)} now has ${n(total)} police-recorded collisions. Lists re-ranked.`,
    });
  };
  const upload = () => {
    if (Platform.OS !== "web") return;
    const input = (fileInput.current ??= Object.assign(document.createElement("input"), {
      type: "file",
      accept: ".csv,text/csv",
    }));
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 2_000_000)
        return onMessage({ text: "That file is too large (2 MB at most).", error: true });
      const { changes, errors, count: rows } = readTemplate(await f.text(), citySegments);
      if (rows) onApply(changes);
      onMessage({
        text: [
          rows
            ? `Used ${rows} row${rows > 1 ? "s" : ""} from ${f.name}. Lists re-ranked.`
            : `Nothing changed from ${f.name}.`,
          ...errors.slice(0, 8),
          errors.length > 8 ? `…and ${errors.length - 8} more.` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        error: errors.length > 0,
      });
      input.value = "";
    };
    input.click();
  };

  return (
    <View
      {...noPrint}
      testID="landing-edit-panel"
      style={[cardStyle(c), { padding: 16, gap: 16 }]}
    >
      <View style={{ gap: 4 }}>
        <T heading size={18}>
          Try your own numbers
        </T>
        <T size={13} muted style={{ lineHeight: 19 }}>
          Change a daily volume, capacity or collision count right in the table, or add data below.
          All 24 lists re-rank right away with the same rules. Your edits stay in this browser only.
        </T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button
          label="Undo"
          icon={Undo2}
          outline
          disabled={!edits.history.length}
          onPress={() => onUpdate(undoEdit(edits))}
        />
        <Button label="Reset to City data" icon={RotateCcw} outline onPress={onReset} />
      </View>

      <View style={{ gap: 8 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          Add new data
        </T>
        <Input
          search
          placeholder={`Find a segment in Ward ${ward}`}
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setPicked(undefined);
          }}
          accessibilityLabel={`Find a segment in Ward ${ward}`}
        />
        {matches.map((s) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            onPress={() => {
              setPicked(s.id);
              setQuery(label(s));
            }}
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
          >
            <T size={14}>{`${label(s)}${s.volume === undefined ? " (no count yet)" : ""}`}</T>
          </Pressable>
        ))}
        {segment && (
          <View style={{ gap: 10 }}>
            <T size={13} muted>
              {`Highest count ${n(segment.volume)} · capacity ${n(segment.capacity)} · ${n(segment.collisions)} police-recorded collisions`}
            </T>
            <Row2>
              <Input
                placeholder="New traffic count"
                value={count}
                onChangeText={setCount}
                inputMode="numeric"
                accessibilityLabel="New traffic count"
                style={{ flex: 1, minWidth: 160 }}
              />
              <Button label="Add count" onPress={addCount} />
            </Row2>
            <Row2>
              <Input
                placeholder="Extra crashes"
                value={crashes}
                onChangeText={setCrashes}
                inputMode="numeric"
                accessibilityLabel="Extra crashes"
                style={{ flex: 1, minWidth: 160 }}
              />
              <Button label="Add crashes" onPress={addCrashes} />
            </Row2>
            <T size={13} muted>
              Lane type (sets the LOS E capacity)
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {laneOptions.map((o) => {
                const on = segment.capacity === o.capacity;
                return (
                  <Pressable
                    key={o.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      onSetValue(segment.id, "capacity", o.capacity);
                      onMessage({ text: `${label(segment)}: ${o.label}, capacity ${n(o.capacity)}.` });
                    }}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 12,
                      borderRadius: 12,
                      justifyContent: "center",
                      borderWidth: 1,
                      borderColor: on ? c.primaryOutline : c.border,
                      backgroundColor: on ? c.primary : c.surface,
                    }}
                  >
                    <T size={12} style={{ color: on ? c.onPrimary : c.ink }}>
                      {`${o.label} · ${n(o.capacity)}`}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {Platform.OS === "web" && (
        <View style={{ gap: 8 }}>
          <T size={14} style={{ fontFamily: fonts.bold }}>
            Upload a CSV
          </T>
          <T size={13} muted>
            Columns: Ward, Road, From, To, Daily volume, Capacity, Collisions. Blank cells keep the value
            as it is.
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button label="Upload CSV" icon={Upload} onPress={upload} />
            <Button
              label="Download template"
              icon={Download}
              outline
              onPress={() =>
                download(
                  new TextEncoder().encode(templateCsv(segments)),
                  "Norman Flow ranked lists template.csv",
                  csvType,
                )
              }
            />
          </View>
        </View>
      )}

      <View style={{ gap: 8 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          Saved versions
        </T>
        <Row2>
          <Input
            placeholder="Name this version"
            value={name}
            onChangeText={setName}
            accessibilityLabel="Version name"
            maxLength={60}
            style={{ flex: 1, minWidth: 160 }}
          />
          <Button
            label="Save this version"
            onPress={() => {
              const trimmed = name.trim();
              if (!trimmed) return onMessage({ text: "Give the version a name.", error: true });
              onUpdate({
                ...edits,
                versions: [
                  {
                    id: String(Date.now()),
                    name: trimmed,
                    savedAt: new Date().toISOString(),
                    overrides: edits.overrides,
                  },
                  ...edits.versions,
                ],
              });
              setName("");
              onMessage({ text: `Saved “${trimmed}”.` });
            }}
          />
        </Row2>
        {edits.versions.length === 0 ? (
          <T size={13} muted>
            No saved versions yet.
          </T>
        ) : (
          edits.versions.map((v) => {
            const changed = Object.keys(v.overrides).length;
            return (
              <View
                key={v.id}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}
              >
                <View style={{ flex: 1 }}>
                  <T size={14} style={{ fontFamily: fonts.bold }}>
                    {v.name}
                  </T>
                  <T size={12} muted>
                    {`${changed} changed segment${changed === 1 ? "" : "s"} · ${new Date(v.savedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`}
                  </T>
                </View>
                <Button
                  label="Load"
                  outline
                  onPress={() => {
                    onUpdate(pushEdit(edits, v.overrides));
                    onMessage({ text: `Loaded “${v.name}”.` });
                  }}
                />
                <Button
                  label="Delete"
                  outline
                  danger
                  onPress={() =>
                    onUpdate({ ...edits, versions: edits.versions.filter((x) => x.id !== v.id) })
                  }
                />
              </View>
            );
          })
        )}
      </View>

      {message && (
        <T
          size={13}
          accessibilityLiveRegion="polite"
          testID="landing-message"
          style={{ color: message.error ? c.dangerText : c.successText, lineHeight: 19 }}
        >
          {message.text}
        </T>
      )}
    </View>
  );
}

function Row2({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      {children}
    </View>
  );
}

function Cta({ desktop }: { desktop: boolean }) {
  const c = useTheme();
  return (
    <OnHeader.Provider value>
      <View
        {...noPrint}
        style={{ borderRadius: 20, padding: desktop ? 28 : 20, gap: 14, backgroundColor: c.header }}
      >
        <T heading size={21}>
          See these roads on a map
        </T>
        <CtaButton desktop={desktop} testID="landing-cta-bottom" />
      </View>
    </OnHeader.Provider>
  );
}

function Footer() {
  return (
    <View style={{ alignItems: "center", gap: 4, paddingTop: 4 }}>
      <T size={12} muted style={{ textAlign: "center" }}>
        Data sources: City of Norman FY26 traffic counts · ACOG LOS E capacities · Norman Police crash reports
      </T>
      <T size={12} muted style={{ textAlign: "center" }}>
        {`Ranked lists only · Built by Team LINGGO · Data as of ${dataDate}`}
      </T>
    </View>
  );
}
