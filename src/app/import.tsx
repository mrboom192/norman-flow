import { useEffect, useMemo, useState } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { router } from "expo-router";
import {
  Check,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
  Upload,
  ArrowLeft,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Button,
  Card,
  Chip,
  IconButton,
  Row,
  Screen,
  T,
  Logo,
} from "../components/ui";
import { useTourTarget } from "../components/tourTargets";
import { importNote, OfficialNote } from "../components/OfficialNote";
import { addDataAlso, addDataSteps, addDataText } from "../config/addData";
import { useRestoreLabel, useRestoreOriginal } from "../components/ResetActions";
import { runPipeline } from "../analysis/pipeline";
import { fonts, useTheme } from "../theme";
import { crashYears, parseFile, pickFiles, Picked } from "../services/files";
import { takePendingImport } from "../services/pendingImport";
import { MappingError, Aliases } from "../analysis/parse/columns";
import { paintStartup } from "../services/startup";
import { combine, DatasetFile, flowStorage, isFoundation, useFlow } from "../store/useFlow";
import {
  formatSavedAt,
  readVersionFile,
  type SavedVersion,
} from "../services/savedVersions";
import { AdminOnly } from "../components/AdminOnly";
import { RawPreviewCard } from "../components/RawPreviewCard";
import { applyRawUploads, type RawChoice } from "../services/rawImport";
import { saveImportReports, setDrafts } from "../services/importReports";
import { downloadCleaningReport, importNothingChanges } from "../services/cleaningReport";
// Let React commit and paint before starting synchronous workbook parsing or
// analysis (with the same background-tab fallback as startup).
const paintLoadingScreen = paintStartup;
// City admins only: everyone else sees a short note (src/components/AdminOnly).
export default function Import() {
  return (
    <AdminOnly title="Add new data">
      <ImportPage />
    </AdminOnly>
  );
}

function ImportPage() {
  const c = useTheme(),
    state = useFlow();
  const restore = useRestoreOriginal(() => router.back());
  const restoreTitle = useRestoreLabel();
  const [picked, setPicked] = useState<Picked[]>([]),
    [parsed, setParsed] = useState<DatasetFile[]>([]),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState("Preparing your import…"),
    [error, setError] = useState(""),
    [mapping, setMapping] = useState<MappingError | null>(null),
    [aliases, setAliases] = useState<Aliases>(state.aliases),
    [kind, setKind] = useState<"traffic" | "collisions">("traffic"),
    [stage, setStage] = useState("choose"),
    // Raw counts and crashes are recognized by their contents and ranked
    // with the team's rules: there's no separate "Advanced" mode.
    [rawChoices, setRawChoices] = useState<Record<string, RawChoice>>({}),
    // A downloaded saved version (Menu → Saved versions → Open a saved file).
    [version, setVersion] = useState<SavedVersion | null>(null);
  const advanced = false;
  async function parse(
    files: Picked[],
    mappings: Aliases,
    force?: "traffic" | "collisions",
  ) {
    setBusy(true);
    setError("");
    setMapping(null);
    setVersion(null);
    try {
      const saved = files.map((f) => readVersionFile(f));
      if (saved.some(Boolean)) {
        if (files.length > 1)
          throw new Error(
            "Open a saved version file on its own, not with other files.",
          );
        setPicked([]);
        setParsed([]);
        setVersion(saved[0]!);
        setStage("preview");
        return;
      }
      const next: DatasetFile[] = [];
      for (const [index, f] of files.entries()) {
        const label = `File ${index + 1} of ${files.length} · ${f.name}`;
        setProgress(`Checking ${label}`);
        await paintLoadingScreen();
        next.push(
          await parseFile(
            f,
            mappings,
            force,
            (percent) => setProgress(`Checking ${label} · ${percent}%`),
            { advanced },
          ),
        );
      }
      setPicked([]);
      setParsed(next);
      setStage("preview");
    } catch (e) {
      if (e instanceof MappingError) {
        setMapping(e);
        setStage("mapping");
      } else {
        setError(e instanceof Error ? e.message : String(e));
        setPicked([]);
        setParsed([]);
        setStage("choose");
      }
    } finally {
      setBusy(false);
    }
  }
  // A file fixed by "Fix file format" ("Use this file to re-rank"): read it
  // as if it had been chosen here.
  useEffect(() => {
    const t = setTimeout(() => {
      const file = takePendingImport();
      if (!file) return;
      setPicked([file]);
      setBusy(true);
      void parse([file], aliases).finally(() => setBusy(false));
    }, 0);
    return () => clearTimeout(t);
    // Once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function choose() {
    if (busy) return;
    setError("");
    setBusy(true);
    setProgress("Choose files to import…");
    try {
      const files = await pickFiles(async (name, index, total) => {
        setProgress(`Reading file ${index} of ${total} · ${name}`);
        await paintLoadingScreen();
      });
      if (!files.length) return;
      setPicked(files);
      await parse(files, aliases);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  // Raw count or crash files become re-ranked results (their rows are never saved).
  const applied = useMemo(
    () => applyRawUploads(state.files, parsed, rawChoices),
    [state.files, parsed, rawChoices],
  );
  // Each raw file's import report, for "See full report" (before Confirm too).
  useEffect(() => {
    setDrafts(
      applied.previews,
      Object.fromEntries(parsed.map((f) => [f.name, f.raw?.sheet])),
    );
  }, [applied, parsed]);
  const waitingForYear = applied.previews.some(
    (p) => p.kind === "counts" && p.needsYear,
  );
  const nextFiles = useMemo(
    () =>
      // A saved version replaces the added files with its own.
      version
        ? [
            ...state.files.filter(isFoundation),
            ...version.uploads,
          ]
        : [
            ...state.files.filter(
              (f) =>
                isFoundation(f) ||
                (!applied.files.some((p) => p.name === f.name) &&
                  !(
                    applied.files.some((p) => p.data.segments.length) &&
                    f.data.segments.length
                  ) &&
                  !(
                    applied.files.some((p) => p.data.wards.length) &&
                    f.data.wards.length
                  ) &&
                  // A results file from the Excel tool or Colab replaces the
                  // earlier ones; raw uploads build on them (counts keep
                  // their year, crash points merge by ID).
                  !(
                    applied.files.some((p) => p.data.summaries && !p.countYear && !p.data.crashPoints?.length) &&
                    f.data.summaries
                  ) &&
                  !(
                    parsed.some((p) => p.data.crashPoints && !p.raw) && f.data.crashPoints
                  )),
            ),
            ...applied.files,
          ],
    [state.files, parsed, version, applied],
  );
  const nextSettings = version?.settings ?? state.settings;
  const previous = useMemo(() => combine(state.files), [state.files]),
    next = useMemo(() => combine(nextFiles), [nextFiles]);
  // Run every check before anything is saved; a failed check changes nothing.
  const check = useMemo(() => {
    if (stage !== "preview") return null;
    if (
      parsed.some((f) => f.data.segments.length && !f.data.traffic.length) &&
      !next.summaries &&
      !advanced
    )
      return {
        error:
          "New road segments need matching rankings. Add the new traffic counts and crash data with them, or choose the Excel tool or Colab’s norman_flow_rankings.csv from the same run.",
      };
    try {
      return { results: runPipeline(next, nextSettings) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [stage, parsed, next, advanced, nextSettings]);
  const newResults = parsed.some((f) => f.data.summaries),
    newCrashes = parsed.some((f) => f.data.crashPoints);
  async function confirm() {
    if (busy) return;
    setBusy(true);
    setProgress("Matching records and calculating ward rankings…");
    await paintLoadingScreen();
    try {
      if (version) state.openVersion(version);
      else {
        state.set({ aliases });
        state.commit(
          nextFiles,
          `Imported ${parsed.map((f) => f.name).join(", ")}`,
        );
        // The import reports go to the server (admins only), for Menu →
        // Update data → Import reports and What changed's "See full report".
        setProgress("Saving the import report…");
        const saved = await saveImportReports(
          applied.previews.map((p) => p.name),
        );
        state.set({ lastImportReports: saved.ids });
      }
      setProgress("Saving your analysis on this device…");
      await flowStorage.flush();
      state.set({ persistenceError: null });
      router.replace("/diagnostics");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const filesTarget = useTourTarget("import-files");
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <Screen topBand>
        <Row style={{ justifyContent: "flex-start", gap: 12 }}>
          <IconButton
            icon={ArrowLeft}
            label="Back"
            onPress={() => {
              if (busy) return;
              if (router.canGoBack()) router.back();
              else router.replace("/");
            }}
          />
          <T heading size={27} style={{ flex: 1 }}>
            Add new data
          </T>
        </Row>
        <OfficialNote body={importNote} />
        <View {...filesTarget}>
          <Card>
            <View
              style={{
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: c.border,
                borderRadius: 18,
                padding: 24,
                alignItems: "center",
                gap: 14,
              }}
            >
              <Upload size={32} color={c.primaryText} />
              <T heading size={20}>
                Add your data
              </T>
              <T size={14} style={{ textAlign: "center", lineHeight: 20 }}>
                {advanced
                  ? "Raw traffic counts and collisions: CSV or XLSX\nRoad segments and wards: KML, KMZ or GeoJSON"
                  : addDataText}
              </T>
              {!advanced && (
                <T muted size={12} style={{ textAlign: "center" }}>
                  {addDataAlso}
                </T>
              )}
              <Button
                label={
                  picked.length || parsed.length
                    ? "Choose different files"
                    : "Choose files"
                }
                onPress={choose}
                disabled={busy}
              />
            </View>
          </Card>
        </View>
        {Boolean(error) && (
          <Card>
            <T
              style={{ color: c.primaryText }}
              accessibilityLiveRegion="polite"
            >
              {error}
            </T>
          </Card>
        )}
        {stage === "mapping" && mapping && (
          <Card>
            <T heading size={20}>
              Match your columns
            </T>
            <T muted size={13}>
              {mapping.message} Column order doesn’t matter. Your choices are
              saved on this device for future imports.
            </T>
            <Row>
              <Chip
                label="Traffic counts"
                active={kind === "traffic"}
                onPress={() => setKind("traffic")}
              />
              <Chip
                label="Collisions"
                active={kind === "collisions"}
                onPress={() => setKind("collisions")}
              />
            </Row>
            {mapping.fields.map((field) => (
              <View key={field} style={{ gap: 8 }}>
                <T heading size={18}>
                  {field}
                </T>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {mapping.headers.map((h) => (
                    <Chip
                      key={h}
                      label={h}
                      active={aliases[field]?.[0] === h}
                      onPress={() =>
                        setAliases((a) => ({ ...a, [field]: [h] }))
                      }
                    />
                  ))}
                </View>
              </View>
            ))}
            <Button
              label="Use these columns"
              disabled={busy || mapping.fields.some((f) => !aliases[f]?.length)}
              onPress={() => parse(picked, aliases, kind)}
            />
          </Card>
        )}
        {stage === "preview" && (
          <>
            {!!next.summaries?.length && next.collisions.length > 0 && (
              <T muted>
                Uploaded case records will be used for collision totals in place
                of the published segment totals. The CSV has no case IDs to
                deduplicate. Supply the complete collision history for the
                period you want to rank.
              </T>
            )}
            <Card>
              <Row>
                <T heading size={21}>
                  Review your update
                </T>
                <Check color={c.primaryText} size={23} />
              </Row>
              <T muted size={13} testID="import-nothing-changes">
                {importNothingChanges}
              </T>
              {version && (
                <View style={{ gap: 4 }}>
                  <T size={14} style={{ fontFamily: fonts.bold }}>
                    Saved version: {version.name}
                  </T>
                  <T muted size={12}>
                    Saved {formatSavedAt(version.savedAt)} ·{" "}
                    {version.uploads.length
                      ? `${version.uploads.length} added file${version.uploads.length === 1 ? "" : "s"}`
                      : "the original data"}
                    . Opening it replaces the files you’ve added.
                  </T>
                </View>
              )}
              {parsed.map((f) => (
                <View key={f.name} style={{ gap: 4 }}>
                  <T size={14}>{f.name}</T>
                  <T muted size={12}>
                    {f.summary}
                  </T>
                </View>
              ))}
            </Card>
            {applied.previews.map((p) => (
              <RawPreviewCard
                key={p.name}
                preview={p}
                onReport={() =>
                  router.push({
                    pathname: "/import-report",
                    params: { id: `preview:${p.name}` },
                  })
                }
                onDownloadCleaning={() =>
                  void downloadCleaningReport(applied.previews, rawChoices)
                }
                choice={rawChoices[p.name] ?? {}}
                onChoose={(c) =>
                  setRawChoices((all) => ({ ...all, [p.name]: { ...all[p.name], ...c } }))
                }
              />
            ))}
            {check?.error ? (
              <Card>
                <Row style={{ justifyContent: "flex-start", gap: 10 }}>
                  <TriangleAlert size={20} color={c.primaryDeep} />
                  <T heading size={19}>
                    This file can’t be used
                  </T>
                </Row>
                <T size={13} accessibilityLiveRegion="polite">
                  {check.error}
                </T>
                <T muted size={12}>
                  Nothing has been changed. Your current rankings are still in
                  place.
                </T>
              </Card>
            ) : check?.results ? (
              <Card>
                <Row style={{ justifyContent: "flex-start", gap: 10 }}>
                  <ShieldCheck size={20} color={c.ink} />
                  <T heading size={19}>
                    {check.results.official
                      ? "Results file check passed"
                      : "Results calculated in the app"}
                  </T>
                </Row>
                <T muted size={12}>
                  {check.results.official
                    ? "Every ward rank matches the file’s ward_ranks, and every V/C equals volume ÷ capacity."
                    : "These rankings are calculated in the app and won’t match the team’s Excel tool."}
                </T>
                <T size={13}>
                  {
                    new Set(
                      Object.values(check.results.wards).flatMap((w) =>
                        w.vc.map((s) => s.id),
                      ),
                    ).size
                  }{" "}
                  segments ranked
                </T>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {Object.entries(check.results.wards).map(([ward, lists]) => (
                    <Chip key={ward} label={`W${ward}: ${lists.vc.length}`} />
                  ))}
                </View>
                {newResults && !newCrashes && (
                  <T muted size={12}>
                    Hotspot layer:{" "}
                    {crashYears(next.crashPoints ?? []).slice(3) || "earlier"}{" "}
                    data. Add a crash points file to update it.
                  </T>
                )}
              </Card>
            ) : null}
            <Card>
              <T heading size={20}>
                What changes
              </T>
              {[
                [
                  "Road segments",
                  previous.segments.length,
                  next.segments.length,
                ],
                [
                  "Ward boundaries",
                  new Set(previous.wards.map((w) => w.id)).size,
                  new Set(next.wards.map((w) => w.id)).size,
                ],
                [
                  "Traffic counts",
                  previous.traffic.length,
                  next.traffic.length,
                ],
                [
                  "Crash locations (map only)",
                  previous.crashPoints?.length ?? 0,
                  next.crashPoints?.length ?? 0,
                ],
                [
                  "Unique collisions",
                  previous.collisions.length,
                  next.collisions.length,
                ],
              ].map(([label, before, after]) => (
                <Row key={String(label)}>
                  <T size={13}>{label}</T>
                  <T size={13}>
                    {before} → {after}
                  </T>
                </Row>
              ))}
              <T muted size={12}>
                Traffic files add years. Matching collision IDs are merged. New
                road or ward layers replace earlier layers of that kind.
                Uploading the same filename replaces that file.
              </T>
              {!next.segments.length && (
                <T size={12} style={{ color: c.primaryText }}>
                  Road segments are still missing. These records will be saved,
                  but cannot be matched until a segment file is added.
                </T>
              )}
              <Button
                label={
                  busy
                    ? "Running analysis…"
                    : version
                      ? "Open saved version"
                      : "Import"
                }
                onPress={confirm}
                disabled={busy || Boolean(check?.error) || waitingForYear}
              />
              {waitingForYear && (
                <T muted size={12}>
                  Pick the count year above to continue.
                </T>
              )}
            </Card>
          </>
        )}
        {stage === "choose" && (
          <Card>
            <T heading size={19}>
              A few taps, no manual cleanup
            </T>
            <T muted size={13}>
              {addDataSteps.map((step, i) => `${i + 1}. ${step}`).join("\n")}
            </T>
            <Button
              outline
              danger
              icon={RotateCcw}
              label={restoreTitle}
              disabled={busy}
              // Asks Restore / Cancel first.
              onPress={restore.ask}
            />
          </Card>
        )}
      </Screen>
      {busy && (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: c.background,
              padding: 24,
              alignItems: "center",
              justifyContent: "center",
              gap: 20,
            },
          ]}
          accessibilityViewIsModal
          accessibilityLiveRegion="polite"
          accessibilityLabel="Import in progress"
        >
          <Logo size={72} />
          <ActivityIndicator size="large" color={c.primaryText} />
          <T heading size={26}>
            Preparing your data
          </T>
          <T style={{ textAlign: "center" }}>{progress}</T>
          <T muted size={13} style={{ textAlign: "center" }}>
            Keep the app open. Large files can take a little longer.
          </T>
        </View>
      )}
      {restore.dialog}
    </SafeAreaView>
  );
}
