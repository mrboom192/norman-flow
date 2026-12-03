// "Upload data" on /landing: the same files the app accepts, recognized by
// their contents (new-year traffic counts, crash exports, the Norman Flow
// Excel tool, the Colab results CSV) plus the page's own edit template CSV.
// Counts, crashes and results go through the app's own engine
// (src/analysis/landingUpload.ts → applyRawUploads / rerank); the template
// re-ranks with the same rankSegments. Preview first, then Apply. Files are
// read only in this browser and never sent anywhere.
import { FileUp, Upload, X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import {
  type AllLists,
  applyOverrides,
  citySegments,
  type EditField,
  type LandingSegment,
  type Overrides,
  rankAll,
  rankMoves,
  readTemplate,
} from "../analysis/landing";
import { applyLandingUpload, type LandingUpload } from "../analysis/landingUpload";
import type { CrashPoint } from "../analysis/types";
import { parseFile, type Picked, pickFiles, UploadRejected } from "../services/files";
import { loadLandingBase } from "../services/landingBase";
import { fetchOfficialFiles } from "../services/officialData";
import type { RawChoice } from "../services/rawImport";
import type { DatasetFile } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { RawPreviewCard } from "./RawPreviewCard";
import { Button, Card, T } from "./ui";

export const filesStayNote = "Files stay on your device.";
export const mapFileMessage =
  "That’s a Norman Flow map file. Map files don’t change the ranked lists, so nothing was changed.";
const unreadable = "That file couldn’t be read, so nothing was changed.";

const plural = (x: number, one: string, many = `${one}s`) =>
  `${x.toLocaleString("en-US")} ${x === 1 ? one : many}`;

/** The page's edits with a template's changes on top (City values aren't edits). */
export function mergeTemplate(
  current: Overrides,
  changes: Overrides,
  city: LandingSegment[] = citySegments,
): Overrides {
  const cityById = new Map(city.map((s) => [s.id, s]));
  const next = { ...current };
  for (const [id, values] of Object.entries(changes)) {
    const merged = { ...next[id], ...values };
    for (const f of Object.keys(merged) as EditField[])
      if (merged[f] === cityById.get(id)?.[f]) delete merged[f];
    next[id] = merged;
  }
  return next;
}

/** The edit template's header row ("Ward,Road,From,To,…"). */
const isTemplate = (name: string, bytes: Uint8Array) =>
  /\.csv$/i.test(name) &&
  /^﻿?"?ward"?\s*,\s*"?road"?\s*,\s*"?from"?\s*,\s*"?to"?/i.test(
    new TextDecoder().decode(bytes.subarray(0, 200)),
  );

type Pending =
  | { kind: "template"; name: string; overrides: Overrides; rows: number; errors: string[] }
  | { kind: "engine"; name: string; base: DatasetFile[]; parsed: DatasetFile };

export function LandingUploadPanel({
  city = citySegments,
  official = false,
  incoming = null,
  overrides,
  addedCrashes,
  lists,
  onApply,
  trailing,
}: {
  overrides: Overrides;
  addedCrashes: CrashPoint[];
  /** The lists showing now (to say what will change). */
  lists: AllLists;
  onApply: (overrides: Overrides, addedCrashes: CrashPoint[], message: string) => void;
  /** The segment list shown (the official version's, or the bundled one). */
  city?: LandingSegment[];
  /** An official version is shown: uploads go on top of its files. */
  official?: boolean;
  /** A file handed over (from Fix file format): read as if it was chosen. */
  incoming?: { file: Picked; key: number } | null;
  /** Shown in the same row, after Upload data (the page's Revert button). */
  trailing?: React.ReactNode;
}) {
  const c = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [choice, setChoice] = useState<RawChoice>({});

  const result: LandingUpload | null = useMemo(() => {
    if (!pending) return null;
    if (pending.kind === "template")
      return { overrides: pending.overrides, addedCrashes, previews: [] };
    return applyLandingUpload({
      baseFiles: pending.base,
      overrides,
      addedCrashes,
      upload: pending.parsed,
      choice,
      city,
    });
  }, [pending, choice, overrides, addedCrashes, city]);

  // What will change: segments whose rank moves in any of the 24 lists.
  const change = useMemo(() => {
    if (!result) return null;
    const moves = rankMoves(lists, rankAll(applyOverrides(city, result.overrides)));
    const segments = new Set<string>();
    const wards = new Set<string>();
    for (const key of Object.keys(moves)) {
      const [ward, , id] = key.split("|");
      segments.add(id);
      wards.add(ward);
    }
    return { segments: segments.size, wards: wards.size };
  }, [result, lists, city]);

  const needsYear = !!result?.previews.some((p) => p.kind === "counts" && p.needsYear);

  const pick = async () => {
    setError(null);
    let files;
    try {
      files = await pickFiles();
    } catch {
      return setError(unreadable);
    }
    const file = files[0];
    if (!file) return;
    await accept(file);
  };

  /** Reads one file (chosen here or handed over from Fix file format). */
  const accept = async (file: Picked) => {
    setError(null);
    setBusy(true);
    try {
      if (isTemplate(file.name, file.bytes)) {
        const { changes, errors, count } = readTemplate(
          new TextDecoder().decode(file.bytes),
          city,
        );
        if (!count && errors.length) throw new UploadRejected(errors.slice(0, 4).join("\n"));
        setChoice({});
        setPending({
          kind: "template",
          name: file.name,
          overrides: mergeTemplate(overrides, changes, city),
          rows: count,
          errors,
        });
        return;
      }
      const parsed = await parseFile(file, {}, undefined, undefined, { advanced: false });
      if (!parsed.raw && !parsed.data.summaries) throw new UploadRejected(mapFileMessage);
      const base = [
        ...(await loadLandingBase()),
        ...(official ? await fetchOfficialFiles() : []),
      ];
      setChoice({});
      setPending({ kind: "engine", name: file.name, base, parsed });
    } catch (e) {
      setPending(null);
      setError(e instanceof UploadRejected ? e.message : unreadable);
    } finally {
      setBusy(false);
    }
  };

  // A fixed file from Fix file format: read it once per hand-over.
  const lastIncoming = useRef(0);
  useEffect(() => {
    if (!incoming || incoming.key === lastIncoming.current) return;
    lastIncoming.current = incoming.key;
    const t = setTimeout(() => void accept(incoming.file), 0);
    return () => clearTimeout(t);
    // `accept` reads the latest state when it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

  const apply = () => {
    if (!pending || !result || needsYear) return;
    onApply(
      result.overrides,
      result.addedCrashes,
      change?.segments
        ? `Applied ${pending.name}. ${plural(change.segments, "segment")} changed rank in ${plural(change.wards, "ward")}.`
        : `Applied ${pending.name}. No ranks changed.`,
    );
    setPending(null);
  };

  return (
    <View style={{ gap: 10 }} testID="landing-upload">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <Button
          label={busy ? "Reading the file…" : "Upload data"}
          icon={Upload}
          disabled={busy}
          onPress={pick}
        />
        {trailing}
      </View>
      <T size={13} muted>
        {`${filesStayNote} Accepts new-year traffic counts, crash exports, the Norman Flow Excel tool and the edit template (CSV).`}
      </T>
      {error && (
        <T
          size={13}
          testID="landing-upload-error"
          accessibilityLiveRegion="polite"
          style={{ color: c.dangerText, lineHeight: 19 }}
        >
          {error}
        </T>
      )}
      {pending && result && (
        <View style={{ gap: 10 }} testID="landing-upload-preview">
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <FileUp size={18} color={c.primaryText} />
              <T heading size={18} style={{ flex: 1 }}>
                {`Preview: ${pending.name}`}
              </T>
            </View>
            {pending.kind === "template" && (
              <>
                <T size={14}>
                  {`Edit template: ${plural(pending.rows, "row")} with changes.`}
                </T>
                {pending.errors.slice(0, 8).map((e) => (
                  <T key={e} size={12} style={{ color: c.dangerText }}>
                    {e}
                  </T>
                ))}
                {pending.errors.length > 8 && (
                  <T size={12} muted>{`…and ${pending.errors.length - 8} more.`}</T>
                )}
              </>
            )}
            {result.results && <T size={14}>{`Rankings file: ${result.results}.`}</T>}
            {change && !needsYear && (
              <T size={14} testID="landing-upload-change" style={{ fontFamily: fonts.bold }}>
                {change.segments
                  ? `${plural(change.segments, "segment")} will change rank in ${plural(change.wards, "ward")}`
                  : "No ranks will change"}
              </T>
            )}
          </Card>
          {result.previews.map((p) => (
            <RawPreviewCard
              key={p.name}
              preview={p}
              choice={choice}
              onChoose={(next) => setChoice((old) => ({ ...old, ...next }))}
            />
          ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button label="Apply" onPress={apply} disabled={needsYear} />
            <Button label="Cancel" icon={X} outline onPress={() => setPending(null)} />
          </View>
        </View>
      )}
    </View>
  );
}
