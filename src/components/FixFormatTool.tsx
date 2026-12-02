// "Fix file format" (Menu → Update data for admins, and on /landing):
// choose a count or crash file whose layout differs from the accepted one,
// check how its columns map ("Your column → Accepted column", with 3
// sample values each; change any match or mark it "Not in my file"), then
// download it in the accepted layout or use it to re-rank. Every copied
// value is checked against the original first; a file with any change, or a
// required column missing, can't be downloaded. "Check for possible typos"
// only suggests: approved fixes go into a separate "_cleaned" file with a
// change log. Everything runs on this device; nothing is uploaded.
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  ListChecks,
  Upload,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { download } from "../services/download";
import {
  checkUpload,
  type Picked,
  pickFiles,
  UploadRejected,
} from "../services/files";
import {
  type Analysis,
  analyzeFile,
  buildFormatted,
  checkFormatted,
  checkLine,
  type FileKind,
  formatHelp,
  layouts,
  type Mapping,
  matchColumns,
  missingRequired,
  samples,
} from "../services/formatFix";
import {
  applyFixes,
  groupLine,
  kindLabels,
  type Suggestion,
  type SuggestionKind,
  suggestFixes,
} from "../services/formatClean";
import { csvType } from "../services/reportShareActions";
import { fonts, useTheme } from "../theme";
import { Sheet } from "./Sheet";
import { Button, T } from "./ui";

export const kindNames: Record<FileKind, string> = {
  counts: "Traffic counts",
  crashes: "Police crash reports",
};

export function FixFormatTool({
  streets,
  onUse,
}: {
  /** The City's street list for typo checks (loaded when first needed). */
  streets: () => Promise<string[]> | string[];
  /** "Use this file to re-rank": hands the fixed (or cleaned) file on. */
  onUse: (file: Picked) => void;
}) {
  const c = useTheme();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const pick = async () => {
    setError("");
    setNote("");
    let files: Picked[];
    try {
      files = await pickFiles();
    } catch {
      return setError("That file couldn’t be read. Nothing was changed.");
    }
    const file = files[0];
    if (!file) return;
    setBusy(true);
    try {
      if (!/\.(xlsx|xls|csv)$/i.test(file.name))
        throw new UploadRejected("Choose a .xlsx, .xls or .csv file. Nothing was changed.");
      checkUpload(file);
      const a = analyzeFile(file);
      setAnalysis(a);
      setMapping(a.mapping);
    } catch (e) {
      setAnalysis(null);
      setMapping(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // The new file and its cell-by-cell check, rebuilt whenever a match changes.
  const result = useMemo(() => {
    if (!analysis || !mapping) return null;
    const missing = missingRequired(mapping);
    const formatted = buildFormatted(analysis, mapping);
    return { missing, formatted, check: checkFormatted(analysis, formatted) };
  }, [analysis, mapping]);
  const ok = !!result && !result.missing.length && !result.check.changed.length;

  const setKind = (kind: FileKind) => {
    if (!analysis) return;
    setMapping(matchColumns(analysis.table, kind));
  };
  const setColumn = (field: string, col: number) => {
    if (!mapping) return;
    const columns = { ...mapping.columns };
    // A column can only be used once.
    for (const k of Object.keys(columns)) if (columns[k] === col && col >= 0) columns[k] = -1;
    columns[field] = col;
    setMapping({ ...mapping, columns, how: { ...mapping.how, [field]: col < 0 ? "none" : "manual" } });
    setPicking(null);
  };

  return (
    <View style={{ gap: 14 }} testID="fix-format">
      <T size={14} style={{ lineHeight: 20 }}>
        {formatHelp}
      </T>
      <T muted size={12}>
        Runs on this device. The file isn’t uploaded anywhere, and the original is never changed.
      </T>
      <Button
        icon={Upload}
        label={busy ? "Reading the file…" : analysis ? "Choose another file" : "Choose a file"}
        disabled={busy}
        onPress={pick}
      />
      {!!error && (
        <T size={13} testID="fix-error" style={{ color: c.dangerText }}>
          {error}
        </T>
      )}

      {analysis && mapping && result && (
        <>
          <View style={{ gap: 6 }}>
            <T size={15} style={{ fontFamily: fonts.bold }}>
              {`${analysis.file.name}: ${kindNames[mapping.kind]}${mapping.kind === "counts" && analysis.year ? ` (FY${String(analysis.year).slice(-2)})` : ""}`}
            </T>
            <T muted size={12}>
              {`Sheet “${analysis.table.sheet}”, ${analysis.table.rows.length.toLocaleString("en-US")} rows. The fixed file uses sheet “${result.formatted.sheet}” with the header on row 1.`}
            </T>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {(["counts", "crashes"] as FileKind[]).map((k) => (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: mapping.kind === k }}
                  aria-checked={mapping.kind === k}
                  onPress={() => setKind(k)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    justifyContent: "center",
                    borderWidth: 1,
                    borderColor: mapping.kind === k ? c.primaryOutline : c.border,
                    backgroundColor: mapping.kind === k ? c.primaryTint : c.surface,
                  }}
                >
                  <T size={13} style={{ fontFamily: fonts.bold }}>
                    {`This is ${kindNames[k].toLowerCase()}`}
                  </T>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={{ gap: 0 }} testID="fix-mapping">
            <T size={15} style={{ fontFamily: fonts.bold, paddingBottom: 6 }}>
              Your column → Accepted column
            </T>
            {layouts[mapping.kind].fields.map((f, i) => {
              const col = mapping.columns[f.name];
              const missing = col < 0;
              return (
                <View
                  key={f.name}
                  testID={`fix-row-${f.name}`}
                  style={{ gap: 4, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.divider }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Your column for ${f.name}: ${missing ? "Not in my file" : analysis.table.header[col]}. Change`}
                      onPress={() => setPicking(f.name)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        minHeight: 44,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: missing && f.required ? c.dangerText : c.border,
                        backgroundColor: c.surface,
                        maxWidth: "60%",
                      }}
                    >
                      <T size={13} numberOfLines={1} style={{ flexShrink: 1, color: missing ? c.muted : c.ink }}>
                        {missing ? "Not in my file" : analysis.table.header[col] || `(column ${col + 1})`}
                      </T>
                      <ChevronDown size={14} color={c.muted} />
                    </Pressable>
                    <T size={13} muted>
                      →
                    </T>
                    <T size={13} style={{ fontFamily: fonts.bold }}>
                      {f.name}
                      {f.required ? "" : " (optional)"}
                    </T>
                  </View>
                  {missing ? (
                    f.required ? (
                      <T size={12} style={{ color: c.dangerText }}>
                        Required, and not in your file. Pick the column, or add it to the file. Values are never made up.
                      </T>
                    ) : (
                      <T muted size={12}>
                        Not in your file: this column stays empty.
                      </T>
                    )
                  ) : (
                    <T muted size={12} numberOfLines={1}>
                      {`Sample: ${samples(analysis.table, col).map((v) => `“${v}”`).join(", ") || "(empty)"}${mapping.how[f.name] === "content" ? " · matched by its values" : ""}`}
                    </T>
                  )}
                </View>
              );
            })}
            {!!result.formatted.extras.length && (
              <T muted size={12} style={{ paddingTop: 6 }}>
                {`Kept at the end, unchanged: ${result.formatted.extras.join(", ")}.`}
              </T>
            )}
          </View>

          <View
            testID="fix-check"
            style={{
              flexDirection: "row",
              gap: 8,
              alignItems: "flex-start",
              padding: 12,
              borderRadius: 14,
              backgroundColor: c.dataSurface,
            }}
          >
            {ok ? <Check size={18} color={c.successText} /> : <AlertTriangle size={18} color={c.dangerText} />}
            <View style={{ flex: 1, gap: 4 }}>
              <T size={14} testID="fix-check-line" style={{ fontFamily: fonts.bold, color: ok ? c.successText : c.dangerText }}>
                {checkLine(result.check)}
              </T>
              {!!result.missing.length && (
                <T size={12} style={{ color: c.dangerText }}>
                  {`Missing required column${result.missing.length === 1 ? "" : "s"}: ${result.missing.join(", ")}. Download is off until each one is matched.`}
                </T>
              )}
              {result.check.changed.slice(0, 10).map((d, i) => (
                <T key={i} size={12} style={{ color: c.dangerText }}>
                  {`Row ${d.row}, ${d.column}: “${d.before}” became “${d.after}”`}
                </T>
              ))}
              {!!result.check.changed.length && (
                <T size={12} style={{ color: c.dangerText }}>
                  Download is off because a value changed.
                </T>
              )}
            </View>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button
              icon={Download}
              label="Download fixed file"
              disabled={!ok}
              onPress={async () => {
                await download(result.formatted.bytes, result.formatted.name);
                setNote(`Downloaded ${result.formatted.name}.`);
              }}
            />
            <Button
              outline
              icon={FileSpreadsheet}
              label="Use this file to re-rank"
              disabled={!ok}
              onPress={() => onUse({ name: result.formatted.name, bytes: result.formatted.bytes })}
            />
          </View>
          {!!note && (
            <T muted size={12} accessibilityLiveRegion="polite">
              {note}
            </T>
          )}

          {ok && (
            <TypoCheck
              key={`${analysis.file.name}|${JSON.stringify(mapping.columns)}`}
              formatted={result.formatted}
              kind={mapping.kind}
              streets={streets}
              onUse={onUse}
            />
          )}

          <Sheet
            title="Your column"
            visible={picking !== null}
            onClose={() => setPicking(null)}
          >
            <View style={{ gap: 4 }} testID="fix-column-picker">
              {[...analysis.table.header.map((h, i) => ({ i, h })), { i: -1, h: "Not in my file" }].map(({ i, h }) => {
                const on = picking !== null && mapping.columns[picking] === i;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    onPress={() => picking && setColumn(picking, i)}
                    style={{
                      minHeight: 48,
                      paddingHorizontal: 12,
                      borderRadius: 12,
                      justifyContent: "center",
                      backgroundColor: on ? c.primaryTint : "transparent",
                    }}
                  >
                    <T size={14} style={{ fontFamily: on ? fonts.bold : fonts.body }}>
                      {i < 0 ? h : h || `(column ${i + 1})`}
                    </T>
                    {i >= 0 && (
                      <T muted size={12} numberOfLines={1}>
                        {samples(analysis.table, i).join(" · ") || "(empty)"}
                      </T>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </Sheet>
        </>
      )}
    </View>
  );
}

/** Optional: suggestions only, each approved or skipped; a separate "_cleaned" file. */
function TypoCheck({
  formatted,
  kind,
  streets,
  onUse,
}: {
  formatted: ReturnType<typeof buildFormatted>;
  kind: FileKind;
  streets: () => Promise<string[]> | string[];
  onUse: (file: Picked) => void;
}) {
  const c = useTheme();
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [approved, setApproved] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const run = async () => {
    setBusy(true);
    try {
      setList(suggestFixes(formatted, kind, await streets()));
      setApproved(new Set());
    } finally {
      setBusy(false);
    }
  };
  const groups = useMemo(() => {
    const m = new Map<string, Suggestion[]>();
    for (const s of list ?? []) m.set(s.group, [...(m.get(s.group) ?? []), s]);
    return [...m.values()];
  }, [list]);
  const byKind = useMemo(() => {
    const m = new Map<SuggestionKind, Suggestion[][]>();
    for (const g of groups) m.set(g[0].kind, [...(m.get(g[0].kind) ?? []), g]);
    return [...m];
  }, [groups]);
  const toggle = (ids: string[], on: boolean) =>
    setApproved((a) => {
      const next = new Set(a);
      for (const id of ids) if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const chosen = (list ?? []).filter((s) => approved.has(s.id));
  const cleaned = useMemo(
    () => (chosen.length ? applyFixes(formatted, chosen) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formatted, approved],
  );

  if (!list)
    return (
      <Button
        outline
        icon={ListChecks}
        label={busy ? "Checking…" : "Check for possible typos"}
        disabled={busy}
        onPress={run}
      />
    );
  return (
    <View style={{ gap: 10 }} testID="typo-check">
      <T size={15} style={{ fontFamily: fonts.bold }}>
        Possible typos
      </T>
      <T muted size={12}>
        Suggestions only. Nothing changes unless you approve it. Approved fixes go into a separate “_cleaned” file with a change log; the fixed file and your original stay as they are.
      </T>
      {!groups.length && <T size={14}>No possible typos found.</T>}
      {byKind.map(([k, gs]) => (
        <View key={k} style={{ gap: 6 }}>
          <T size={14} style={{ fontFamily: fonts.bold }}>
            {`${kindLabels[k]} (${gs.reduce((n, g) => n + g.length, 0)})`}
          </T>
          {gs.slice(0, 40).map((g) => {
            const all = g.every((s) => approved.has(s.id));
            const some = g.some((s) => approved.has(s.id));
            return (
              <View key={g[0].group} style={{ gap: 4, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: c.divider }}>
                <T size={13}>{groupLine(g)}</T>
                <T muted size={12} numberOfLines={2}>
                  {g[0].reason}
                </T>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  <Button
                    outline={!all}
                    label={all ? "Approved" : g.length > 1 ? `Approve all ${g.length}` : "Approve"}
                    onPress={() => toggle(g.map((s) => s.id), !all)}
                  />
                  {some && <Button outline label="Skip" onPress={() => toggle(g.map((s) => s.id), false)} />}
                  {g.length > 1 && (
                    <Button
                      outline
                      label={open === g[0].group ? "Hide rows" : "Choose rows"}
                      onPress={() => setOpen(open === g[0].group ? null : g[0].group)}
                    />
                  )}
                </View>
                {open === g[0].group &&
                  g.slice(0, 50).map((s) => (
                    <Pressable
                      key={s.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: approved.has(s.id) }}
                      aria-checked={approved.has(s.id)}
                      onPress={() => toggle([s.id], !approved.has(s.id))}
                      style={{ flexDirection: "row", gap: 8, alignItems: "center", minHeight: 40 }}
                    >
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 5,
                          borderWidth: 2,
                          borderColor: approved.has(s.id) ? c.primary : c.muted,
                          backgroundColor: approved.has(s.id) ? c.primary : c.surface,
                        }}
                      />
                      <T size={12} style={{ flex: 1 }} numberOfLines={1}>
                        {`Row ${s.row}: ${s.from || "(blank)"}`}
                      </T>
                    </Pressable>
                  ))}
              </View>
            );
          })}
        </View>
      ))}
      {cleaned && (
        <View style={{ gap: 8 }}>
          <T size={13} testID="typo-approved">
            {`${cleaned.log.length} change${cleaned.log.length === 1 ? "" : "s"} approved.`}
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button
              icon={Download}
              label="Download cleaned file"
              onPress={async () => {
                await download(cleaned.bytes, cleaned.name);
                setNote(`Downloaded ${cleaned.name} with its change log.`);
              }}
            />
            <Button
              outline
              label="Download change log (CSV)"
              onPress={() =>
                download(
                  new TextEncoder().encode(cleaned.logCsv),
                  cleaned.name.replace(/\.xlsx$/, "_change_log.csv"),
                  csvType,
                )
              }
            />
            <Button
              outline
              icon={FileSpreadsheet}
              label="Use the cleaned file to re-rank"
              onPress={() => onUse({ name: cleaned.name, bytes: cleaned.bytes })}
            />
          </View>
        </View>
      )}
      {!!note && (
        <T muted size={12} accessibilityLiveRegion="polite">
          {note}
        </T>
      )}
    </View>
  );
}
