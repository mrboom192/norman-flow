// /landing: the City of Norman's 24 ranked lists (8 wards × V/C, collisions,
// combined), as in "Norman Ward Rankings (24 Lists).xlsx", with "Try your own
// numbers" (edit, upload data, re-rank, revert), Top X, downloads and print.
// Its own page: no tab bar, sidebar, tours, chatbot, sign-in or install banner
// (see the root layout), its own light/dark switch. Edits and uploads last
// only while the page is open: nothing is saved or sent anywhere.
// Ranking uses the app's own rules (src/analysis/landing.ts → rankSegments).
import { router, useFocusEffect } from "expo-router";
import { dataYearsText } from "../analysis/dataYears";
import { requestStartScreen } from "../services/launch";
import Head from "expo-router/head";
import {
  Download,
  FileSpreadsheet,
  Moon,
  Pencil,
  Printer,
  QrCode as QrIcon,
  RotateCcw,
  Sun,
  Undo2,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  applyCapacityWhatIf,
  applyOverrides,
  checkValue,
  citySegments,
  defaultDataLine,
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
  segmentText,
  type SortKey,
  sortRows,
  templateCsv,
  tiedIn,
  topLists,
  topNote,
  topRows,
  wardNumbers,
} from "../analysis/landing";
import type { CapacityLevel, RankKind, RoadChange } from "../analysis/types";
import { scoreText, weightLabel } from "../analysis/rankings";
import {
  CapacityLevelPicker,
  ChangeTag,
  CombinedWeighting,
  WhatIfBanners,
  type WhatIfControl,
} from "../components/CapacityTools";
import { listOfficialRoadChanges, rowsToChanges } from "../services/officialRoadChanges";
import { displayRoad } from "../analysis/roads";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { FixFormatTool } from "../components/FixFormatTool";
import { LandingUploadPanel } from "../components/LandingUpload";
import type { Picked } from "../services/files";
import { loadLandingBase } from "../services/landingBase";
import { combine } from "../store/useFlow";
import { QrPopup } from "../components/QrPopup";
import { Sheet } from "../components/Sheet";
import { capacityStatus, StatusPill } from "../components/decor";
import { useDesktopLayout } from "../components/desktopLayout";
import { RankShield } from "../components/RankShield";
import { safeTop } from "../components/safeTop";
import { Button, cardStyle, Input, Logo, OnHeader, T } from "../components/ui";
import { download } from "../services/download";
import { syncWebChrome } from "../services/webApp";
import {
  fetchOfficialLanding,
  officialCheckMs,
  type OfficialLanding,
  toastText,
} from "../services/officialData";
import {
  emptyEdits,
  hasChanges,
  type LandingEdits,
  pushEdit,
  undoEdit,
} from "../services/landingEdits";
import { fonts, ThemeOverride, useTheme } from "../theme";
import { linggo } from "../theme/palette";

const darkKey = "nf-landing-dark";
/** The last official data this browser saw, so it shows offline too. */
const officialKey = "nf-landing-official";
function readOfficialCache(): OfficialLanding | null {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage?.getItem(officialKey) : null;
    const parsed = raw ? (JSON.parse(raw) as OfficialLanding) : null;
    return parsed?.id && Array.isArray(parsed.segments) && parsed.segments.length ? parsed : null;
  } catch {
    return null;
  }
}
const readOfficialCacheId = () => readOfficialCache()?.id ?? null;
function writeOfficialCache(value: OfficialLanding | null) {
  try {
    if (value) window.localStorage?.setItem(officialKey, JSON.stringify(value));
    else window.localStorage?.removeItem(officialKey);
  } catch {
    // Storage full or blocked: it still shows for this visit.
  }
}
const shortDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const csvType = { mimeType: "text/csv", UTI: "public.comma-separated-values-text" };
const dataDate = new Date(`${landingData.dataDate}T12:00:00`).toLocaleDateString(
  "en-US",
  { month: "short", day: "numeric", year: "numeric" },
);
/** The one name for going back to the City's data, everywhere on /landing. */
export const revertLabel = "Revert to original data";
export const originalNote = "You’re viewing the original data";

export const editsBanner =
  "Your changes aren’t saved. They only last while this page is open and are gone if you refresh or leave. Export to keep a copy.";
/**
 * "Explore in the Norman Flow app": the start screen (Start tour / Go home),
 * as the app's main link opens, once per app open. A push, not a replace,
 * so the browser's Back button returns here.
 */
export function openApp() {
  requestStartScreen();
  router.push("/");
}

// This page's ward and Top X for the rest of the session (sessionStorage:
// cleared when the tab or app closes; nothing about the lists is stored).
const rememberKey = "nf-landing-view";
function remembered(): { ward?: number; top?: number } {
  try {
    const v = JSON.parse(globalThis.sessionStorage?.getItem(rememberKey) ?? "{}");
    return {
      ward: Number.isInteger(v.ward) && v.ward >= 1 && v.ward <= 8 ? v.ward : undefined,
      top: Number.isInteger(v.top) && v.top > 0 ? v.top : undefined,
    };
  } catch {
    return {};
  }
}
function remember(view: { ward: number; top?: number }) {
  try {
    globalThis.sessionStorage?.setItem(rememberKey, JSON.stringify(view));
  } catch {}
}

export const leaveWarning = "Leave? Your changes will be lost. Export first?";
/** Show top: the presets (undefined = All). */
const topPresets = [3, 5, 10, 20];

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
  // The page stays mounted under the app after Explore (so Back returns to
  // it as it was); its tab title only applies while it's on screen.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const toggleDark = () => {
    window.localStorage?.setItem(darkKey, isDark ? "0" : "1");
    setDark(!isDark);
  };
  return (
    <ThemeOverride.Provider
      value={{ primary: linggo.navy, dark: isDark, colorblind: false, landing: true }}
    >
      {/* Its own tab title (otherwise the last page's, e.g. /qr's, stays). */}
      {focused && (
        <Head>
          <title>City of Norman: Ranked Road Segments by Ward · Norman Flow</title>
        </Head>
      )}
      <LandingPage dark={isDark} onToggleDark={toggleDark} />
    </ThemeOverride.Provider>
  );
}

type ListView = RankKind | "all";

/** The City's street list for Fix file format's typo check (loaded when asked). */
async function landingStreets() {
  const inputs = combine(await loadLandingBase());
  const names = new Set<string>();
  for (const seg of inputs.segments)
    for (const x of [seg.road, seg.from, seg.to]) if (x) names.add(x);
  for (const p of inputs.crashPoints ?? [])
    for (const x of [p.street, p.crossStreet]) if (x) names.add(x);
  return [...names];
}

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
  // Its own browser colors: the light header behind the status bar and in
  // Safari's bar; navy behind the installed app's always-white clock.
  useEffect(
    () => syncWebChrome(c.header, dark, dark ? c.header : linggo.header, c.background),
    [c.header, dark, c.background],
  );
  // Fix file format: a fixed file handed to the upload panel.
  const [fixOpen, setFixOpen] = useState(false);
  const [handed, setHanded] = useState<{ file: Picked; key: number } | null>(null);
  // The ward and Top X come back when someone returns from the app (browser
  // Back or Menu → Landing page), for as long as this tab or app is open.
  const [ward, setWard] = useState(() => remembered().ward ?? 1);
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
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Show top X (undefined = All), for every ward, list, print and export.
  const [top, setTop] = useState<number | undefined>(() => remembered().top);
  useEffect(() => remember({ ward, top }), [ward, top]);
  const [customTop, setCustomTop] = useState("");
  const [exportAll, setExportAll] = useState(false);
  // In memory only: a refresh or leaving brings back the City's data.
  const update = (next: LandingEdits) => setEdits(next);
  const edited = hasChanges(edits);

  // Warn before a refresh or closing the tab while changes are on.
  useEffect(() => {
    if (!edited || Platform.OS !== "web" || typeof window === "undefined") return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = leaveWarning;
      return leaveWarning;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edited]);

  // The official data (Finalize data in the app), when one is published:
  // a cached copy first, then the current version. It never switches under
  // the visitor's own changes; it waits until they're reset.
  const [official, setOfficial] = useState<OfficialLanding | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const officialRef = useRef<OfficialLanding | null>(null);
  useEffect(() => {
    officialRef.current = official;
  });
  useEffect(() => {
    let live = true;
    const cached = setTimeout(() => {
      const saved = readOfficialCache();
      if (live && saved && !edited) setOfficial((cur) => cur ?? saved);
    }, 0);
    if (edited) return () => clearTimeout(cached);
    const started = Date.now();
    const check = async () => {
      const next = await fetchOfficialLanding();
      if (!live || next === null) return; // offline or a problem: keep what's shown
      const cur = officialRef.current;
      // A toast only when something was already on screen for a while.
      const announce = !!cur || !!readOfficialCacheId() || Date.now() - started > 10_000;
      if (next === "original") {
        if (!cur) return;
        writeOfficialCache(null);
        setOfficial(null);
        setToast(toastText("Original FY26 data"));
        return;
      }
      if (cur?.id === next.id) return;
      writeOfficialCache(next);
      setOfficial(next);
      if (announce) setToast(toastText(next.label));
    };
    void check();
    const timer = setInterval(check, officialCheckMs);
    const onVisible = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") void check();
    };
    if (Platform.OS === "web" && typeof document !== "undefined")
      document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      clearTimeout(cached);
      clearInterval(timer);
      if (Platform.OS === "web" && typeof document !== "undefined")
        document.removeEventListener("visibilitychange", onVisible);
    };
  }, [edited]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const citySegs = official?.segments ?? citySegments;
  const dataLine = official
    ? `${official.label} · published ${shortDay(official.publishedAt)} · police-recorded collisions`
    : defaultDataLine;

  // What-ifs (not saved): the Combined weighting and LOS C. Official road
  // changes from the City apply for everyone, as in the app.
  const [weight, setWeight] = useState(50);
  const [level, setLevel] = useState<CapacityLevel>("e");
  const whatIf: WhatIfControl = { weight, level, setWeight, setLevel };
  const [roadChanges, setRoadChanges] = useState<Record<string, RoadChange>>({});
  useEffect(() => {
    let live = true;
    listOfficialRoadChanges()
      .then((rows) => live && setRoadChanges(rowsToChanges(rows)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const officialSegs = useMemo(
    () => applyCapacityWhatIf(citySegs, "e", roadChanges),
    [citySegs, roadChanges],
  );
  const city = useMemo(() => rankAll(officialSegs), [officialSegs]);
  const segments = useMemo(
    () => applyOverrides(applyCapacityWhatIf(citySegs, level, roadChanges), edits.overrides),
    [citySegs, level, roadChanges, edits.overrides],
  );
  const lists = useMemo(() => rankAll(segments, weight), [segments, weight]);
  const whatIfOn = weight !== 50 || level === "c";
  // Arrows against the official lists after edits, or with a what-if on.
  const moves = useMemo(
    () => (edited || whatIfOn ? rankMoves(city, lists) : {}),
    [city, lists, edited, whatIfOn],
  );
  const cityById = useMemo(
    () => new Map(citySegs.map((s) => [s.id, s])),
    [citySegs],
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

  // Exports follow Show top unless "Export all rows" is on.
  const exportTop = exportAll ? undefined : top;
  const exportName = `Norman Ward Rankings (24 Lists)${exportTop ? ` - Top ${exportTop}` : ""}${edited ? " - Edited version" : ""}`;
  // Show top, then the weighting and capacity level, printed on the export.
  const exportNote =
    [
      topNote(exportTop),
      weight !== 50 ? `Combined weighting: ${weightLabel(weight)} (custom what-if, not the official rankings).` : "",
      level === "c" ? "LOS C capacities (what-if, not the official rankings)." : "",
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  // The spreadsheet tools load only when a download is asked for.
  const downloadExcel = async () => {
    const [XLSX, { listsWorkbook }] = await Promise.all([
      import("xlsx"),
      import("../analysis/landing"),
    ]);
    const book = listsWorkbook(XLSX, topLists(lists, exportTop), edited, exportNote, dataLine);
    const bytes = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    await download(
      new Uint8Array(bytes),
      `${exportName}.xlsx`,
    );
  };
  const downloadCsv = () =>
    download(
      new TextEncoder().encode(listsCsv(topLists(lists, exportTop), edited, exportNote)),
      `${exportName}.csv`,
      csvType,
    );
  const exportButtons = (
    <>
      <Button label="Export Excel" icon={FileSpreadsheet} onPress={downloadExcel} />
      <Button label="Export CSV" icon={Download} onPress={downloadCsv} />
      {Platform.OS === "web" && (
        <Button label="Print PDF" icon={Printer} outline onPress={() => setPrinting(true)} />
      )}
    </>
  );
  // On screen and in print the lists follow Show top (print: unless "Export all rows").
  const shownTop = printing ? exportTop : top;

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
        <Hero
          dark={dark}
          onToggleDark={onToggleDark}
          pad={pad}
          width={width}
          desktop={desktop}
          dataLine={official ? `${official.label} · police-recorded collisions` : undefined}
        />
        {toast && (
          <View
            testID="landing-official-toast"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            {...noPrint}
            style={{
              alignSelf: "center",
              marginTop: 12,
              marginHorizontal: 16,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: c.cardBorder ?? c.noticeBorder,
              backgroundColor: c.cardBorder ? c.surface : c.noticeFill,
            }}
          >
            <T size={14} style={{ color: c.cardBorder ? c.ink : c.onNotice, fontFamily: fonts.medium }}>
              {toast}
            </T>
          </View>
        )}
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
                gap: 10,
                padding: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: c.cardBorder ?? c.noticeBorder,
                backgroundColor: c.cardBorder ? c.surface : c.noticeFill,
                // A navy edge on the left marks it as a notice on the light page.
                borderLeftWidth: c.cardBorder ? 4 : 1,
                borderLeftColor: c.cardBorder ? c.primaryOutline : c.noticeBorder,
              }}
            >
              <T size={14} style={{ color: c.cardBorder ? c.ink : c.onNotice, fontFamily: fonts.medium, lineHeight: 20 }}>
                {editsBanner}
              </T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {exportButtons}
                <Button
                  label="Undo"
                  icon={Undo2}
                  outline
                  disabled={!edits.history.length}
                  onPress={() => update(undoEdit(edits))}
                />
                <Button
                  label={revertLabel}
                  icon={RotateCcw}
                  outline
                  onPress={() => setConfirmReset(true)}
                />
              </View>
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
            <WhatIfBanners control={whatIf} />
            <CapacityLevelPicker control={whatIf} />
            <TopPicker
              top={top}
              custom={customTop}
              onCustom={setCustomTop}
              onChange={setTop}
              onError={(text) => setMessage({ text, error: true })}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Button
                label={editing ? "Done editing" : "Try your own numbers"}
                icon={Pencil}
                outline={!editing}
                onPress={() => setEditing((e) => !e)}
              />
              {exportButtons}
            </View>
            {top !== undefined && (
              <Pressable
                testID="landing-export-all"
                accessibilityRole="checkbox"
                accessibilityState={{ checked: exportAll }}
                onPress={() => setExportAll((x) => !x)}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: exportAll ? c.primaryOutline : c.muted,
                    backgroundColor: exportAll ? c.primary : c.surface,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {exportAll && (
                    <T size={13} style={{ color: c.onPrimary, fontFamily: fonts.bold }}>
                      ✓
                    </T>
                  )}
                </View>
                <T size={14} style={{ flex: 1 }}>
                  {`Export all rows (not just the top ${top})`}
                </T>
              </Pressable>
            )}
            <Button
              outline
              label="Fix file format"
              onPress={() => setFixOpen(true)}
            />
            <LandingUploadPanel
              incoming={handed}
              city={citySegs}
              official={!!official}
              overrides={edits.overrides}
              addedCrashes={edits.addedCrashes}
              lists={lists}
              onApply={(overrides, addedCrashes, text) => {
                update(pushEdit(edits, overrides, addedCrashes));
                setMessage({ text });
              }}
              trailing={
                // Always shown beside Upload data; off until something changed.
                <Button
                  danger
                  label={revertLabel}
                  icon={RotateCcw}
                  disabled={!edited}
                  onPress={() => setConfirmReset(true)}
                />
              }
            />
            {!edited && (
              <T size={12} muted testID="landing-original-note">
                {originalNote}
              </T>
            )}
            {message && !editing && <MessageLine message={message} />}
            <Sheet title="Fix file format" visible={fixOpen} onClose={() => setFixOpen(false)}>
              <FixFormatTool
                streets={landingStreets}
                onUse={(file) => {
                  setFixOpen(false);
                  setHanded({ file, key: Date.now() });
                }}
              />
            </Sheet>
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
                {`${lists[ward].vc.length} ranked segments · ${dataLine} · ties share a rank`}
              </T>
              {edited && (
                <T size={13} style={{ color: c.dangerText, fontFamily: fonts.bold }}>
                  Edited version
                </T>
              )}
            </View>
            {shown.map((kind, i) => (
              <View key={kind} style={{ gap: 12 }}>
              {kind === "combined" && !printing && (
                <View
                  {...noPrint}
                  testID="landing-weighting"
                  style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: c.cardBorder ?? c.divider, backgroundColor: c.surface }}
                >
                  <CombinedWeighting control={whatIf} />
                </View>
              )}
              <ListTable
                number={listKinds.indexOf(kind) + 1}
                kind={kind}
                ward={ward}
                first={i === 0}
                note={countNote(lists[ward][kind], kind, shownTop)}
                rows={
                  view === kind && !printing
                    ? sortRows(topRows(lists[ward][kind], kind, shownTop), kind, sort.key, sort.ascending)
                    : topRows(lists[ward][kind], kind, shownTop)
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
                weight={weight}
              />
              </View>
            ))}
          </View>

          <Cta desktop={desktop} onLeave={edited ? () => setConfirmLeave(true) : undefined} />
          <Footer official={official} />
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={confirmReset}
        title="Reset to City data?"
        body="All your edits and uploads will be removed and the City’s numbers come back."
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
      <ConfirmDialog
        visible={confirmLeave}
        title={leaveWarning}
        body="Nothing on this page is saved. Export Excel or CSV to keep a copy of your changes."
        onDismiss={() => setConfirmLeave(false)}
        actions={[
          {
            label: "Export Excel",
            onPress: () => {
              setConfirmLeave(false);
              void downloadExcel();
            },
          },
          { label: "Stay", onPress: () => setConfirmLeave(false), tone: "cancel" },
          {
            label: "Leave",
            tone: "destructive",
            onPress: () => {
              setConfirmLeave(false);
              openApp();
            },
          },
        ]}
      />
    </View>
  );
}

const noPrint = { dataSet: { noprint: "1" } } as object;

/** "Showing top 10 of 24 · Includes ties." (or "Showing all 5"). */
export function countNote(rows: LandingRow[], kind: RankKind, top: number | undefined) {
  if (!top || top >= rows.length) return `Showing all ${rows.length}`;
  const shown = topRows(rows, kind, top).length;
  return `Showing top ${top} of ${rows.length}${shown > top ? ` (${shown} rows with ties)` : ""} · Includes ties.`;
}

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
  dataLine,
}: {
  dark: boolean;
  onToggleDark: () => void;
  pad: number;
  width?: number;
  desktop: boolean;
  /** The official version's line, replacing the FY26 one. */
  dataLine?: string;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [qrOpen, setQrOpen] = useState(false);
  const closeQr = useCallback(() => setQrOpen(false), []);
  const headerButton = {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    // Light header: white with a navy edge, so the icons read as buttons.
    backgroundColor: dark ? "rgba(255,255,255,0.14)" : c.surface,
    borderWidth: dark ? 0 : 1,
    borderColor: c.primaryOutline,
  };
  return (
    <OnHeader.Provider value>
      <View
        style={{
          backgroundColor: c.header,
          borderBottomWidth: dark ? 0 : 1,
          borderColor: c.border,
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
              testID="landing-qr"
              accessibilityRole="button"
              accessibilityLabel="Show QR code for this page"
              onPress={() => setQrOpen(true)}
              style={headerButton}
            >
              <QrIcon size={20} color={c.onHeader} />
            </Pressable>
            <Pressable
              {...noPrint}
              testID="landing-dark"
              accessibilityRole="switch"
              accessibilityState={{ checked: dark }}
              accessibilityLabel="Dark mode"
              onPress={onToggleDark}
              style={headerButton}
            >
              {dark ? <Sun size={20} color={c.onHeader} /> : <Moon size={20} color={c.onHeader} />}
            </Pressable>
          </View>
          <View style={{ gap: 6, maxWidth: 760 }}>
            <T heading size={desktop ? 34 : 26} accessibilityRole="header">
              City of Norman: Ranked Road Segments by Ward
            </T>
            <T size={15} style={{ color: c.onHeaderMuted }}>
              {dataLine ?? dataYearsText()}
            </T>
          </View>
        </View>
      </View>
      <QrPopup visible={qrOpen} onClose={closeQr} desktop={desktop} />
    </OnHeader.Provider>
  );
}

/**
 * "Explore in the Norman Flow app →" with "See the map, road details and
 * more." and "Sign in there to save versions across devices." With unsaved
 * changes, `onLeave` asks first.
 */
function CtaButton({
  desktop,
  testID,
  onLeave,
}: {
  desktop: boolean;
  testID: string;
  onLeave?: () => void;
}) {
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
          if (onLeave) onLeave();
          else openApp();
        }}
        style={({ pressed }) => ({
          minHeight: 52,
          paddingHorizontal: 22,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed ? (c.primaryPressed ?? c.primary) : c.primary,
          borderWidth: 2,
          borderColor: c.primaryOutline,
        })}
      >
        <T size={16} style={{ color: c.onPrimary, fontFamily: fonts.bold }}>
          Explore in the Norman Flow app →
        </T>
      </Pressable>
      <View style={{ gap: 2 }}>
        <T size={14} style={{ color: c.onHeaderMuted }}>
          See the map, road details and more.
        </T>
        <T size={14} style={{ color: c.onHeaderMuted }}>
          Sign in there to save versions across devices.
        </T>
      </View>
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
              style={({ pressed }) => ({
                minHeight: 44,
                minWidth: 44,
                flexGrow: grid ? 1 : 0,
                flexBasis: grid ? (options.length > 4 ? "22%" : "45%") : undefined,
                paddingHorizontal: 14,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: c.primaryOutline,
                backgroundColor: on
                  ? pressed
                    ? (c.primaryPressed ?? c.primary)
                    : c.primary
                  : pressed
                    ? c.primaryTint
                    : c.surface,
              })}
            >
              <T size={14} style={{ fontFamily: fonts.bold, color: on ? c.onPrimary : c.primaryText }}>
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

/**
 * A list's sort chips (every column but the road segment): the phone layout
 * and, above the column headers, the desktop table. Same sort state as the
 * headers; hidden when printing.
 */
function SortChips({
  kind,
  sort,
  onSort,
  testIDPrefix,
}: {
  kind: RankKind;
  sort?: { key: SortKey; ascending: boolean };
  onSort: (key: SortKey) => void;
  /** "sort-vc" on phones, "sort-desktop-vc" on desktop. */
  testIDPrefix: string;
}) {
  const c = useTheme();
  return (
    <View {...noPrint} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingBottom: 6 }}>
      {columns[kind]
        .filter((col) => col.key !== "segment")
        .map((col) => {
          const active = sort?.key === col.key;
          return (
            <Pressable
              key={col.key}
              testID={`${testIDPrefix}-${col.key}`}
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
                borderColor: c.primaryOutline,
                backgroundColor: active ? c.primary : c.surface,
              }}
              hitSlop={4}
            >
              <T size={12} style={{ fontFamily: fonts.bold, color: active ? c.onPrimary : c.primaryText }}>
                {`${col.label}${active && (col.key !== "rank" || !sort!.ascending) ? (sort!.ascending ? " ↑" : " ↓") : ""}`}
              </T>
            </Pressable>
          );
        })}
    </View>
  );
}

function ListTable({
  number,
  kind,
  ward,
  first,
  note,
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
  weight = 50,
}: {
  /** The Combined weighting (V/C share); scores get one decimal off 50/50. */
  weight?: number;
  number: number;
  kind: RankKind;
  ward: number;
  first: boolean;
  /** "Showing top 10 of 24 · Includes ties." */
  note: string;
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
      {/* The same chips as on phones, sharing the column headers' sort. */}
      <SortChips kind={kind} sort={sort} onSort={onSort} testIDPrefix={`sort-desktop-${kind}`} />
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
                  <View style={{ gap: 4, alignItems: "flex-start" }}>
                    <T size={14} style={{ fontFamily: fonts.bold }}>
                      {displayRoad(r.road)}
                    </T>
                    <ChangeTag segment={r} compact />
                  </View>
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
                    {col.key === "vcRank"
                      ? String(r.vcRank ?? "N/A")
                      : col.key === "collisionRank"
                        ? String(r.collisionRank ?? "N/A")
                        : scoreText(r.combinedScore, weight)}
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
      <SortChips kind={kind} sort={sort} onSort={onSort} testIDPrefix={`sort-${kind}`} />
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
                <ChangeTag segment={r} compact />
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
                      {kind === "collisions" ? n(r.collisions) : scoreText(r.combinedScore, weight)}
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
      <T size={13} muted testID={`landing-count-${kind}`}>
        {note}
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
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string>();
  const [count, setCount] = useState("");
  const [crashes, setCrashes] = useState("");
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
          All 24 lists re-rank right away with the same rules. Your changes last only while this page is open.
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
        <Button label={revertLabel} icon={RotateCcw} outline onPress={onReset} />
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
                      borderColor: c.primaryOutline,
                      backgroundColor: on ? c.primary : c.surface,
                    }}
                  >
                    <T size={12} style={{ fontFamily: fonts.bold, color: on ? c.onPrimary : c.primaryText }}>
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
            Edit template (CSV)
          </T>
          <T size={13} muted>
            Columns: Ward, Road, From, To, Daily volume, Capacity, Collisions. Blank cells keep the value
            as it is. Fill it in, then use Upload data above.
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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

      {message && <MessageLine message={message} />}
    </View>
  );
}

function MessageLine({ message }: { message: { text: string; error?: boolean } }) {
  const c = useTheme();
  return (
    <T
      size={13}
      accessibilityLiveRegion="polite"
      testID="landing-message"
      style={{ color: message.error ? c.dangerText : c.successText, lineHeight: 19 }}
    >
      {message.text}
    </T>
  );
}

/** Show top: Top 3, 5, 10, 20, All, or a typed number. Ties at the cutoff are kept. */
function TopPicker({
  top,
  custom,
  onCustom,
  onChange,
  onError,
}: {
  top: number | undefined;
  custom: string;
  onCustom: (text: string) => void;
  onChange: (n: number | undefined) => void;
  onError: (text: string) => void;
}) {
  const isPreset = top === undefined || topPresets.includes(top);
  const applyCustom = () => {
    const text = custom.trim();
    if (!text) return;
    if (!/^\d+$/.test(text) || Number(text) < 1)
      return onError("Show top needs a whole number, 1 or more.");
    onChange(Math.min(Number(text), 999));
  };
  return (
    <View style={{ gap: 8 }}>
      <Picker
        label="Show top"
        testID="landing-top"
        options={[
          ...topPresets.map((n) => ({ key: String(n), label: `Top ${n}`, a11y: `Top ${n}` })),
          { key: "all", label: "All", a11y: "All rows" },
        ]}
        value={top === undefined ? "all" : isPreset ? String(top) : "custom"}
        onChange={(k) => {
          onCustom("");
          onChange(k === "all" ? undefined : Number(k));
        }}
        grid={false}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Input
          placeholder="Or type a number"
          value={custom}
          onChangeText={onCustom}
          onSubmitEditing={applyCustom}
          onBlur={applyCustom}
          inputMode="numeric"
          accessibilityLabel="Show top, custom number"
          testID="landing-top-custom"
          style={{ width: 170 }}
        />
        <T size={13} muted>
          Includes ties.
        </T>
      </View>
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

function Cta({ desktop, onLeave }: { desktop: boolean; onLeave?: () => void }) {
  const c = useTheme();
  return (
    <OnHeader.Provider value>
      <View
        {...noPrint}
        style={{
          borderRadius: 20,
          padding: desktop ? 28 : 20,
          gap: 14,
          backgroundColor: c.header,
          borderWidth: c.cardBorder ? 1 : 0,
          borderColor: c.cardBorder ?? c.border,
        }}
      >
        <T heading size={21}>
          See these roads on a map
        </T>
        <CtaButton desktop={desktop} testID="landing-cta-bottom" onLeave={onLeave} />
      </View>
    </OnHeader.Provider>
  );
}

function Footer({ official }: { official: OfficialLanding | null }) {
  return (
    <View style={{ alignItems: "center", gap: 4, paddingTop: 4 }}>
      <T size={12} muted style={{ textAlign: "center" }}>
        Data sources: City of Norman FY26 traffic counts · ACOG LOS E capacities · Norman Police crash reports
      </T>
      <T size={12} muted style={{ textAlign: "center" }}>
        {official
          ? `Ranked lists only · Built by Team LINGGO · Official data: ${official.label}, published ${shortDay(official.publishedAt)}`
          : `Ranked lists only · Built by Team LINGGO · Data as of ${dataDate}`}
      </T>
    </View>
  );
}
