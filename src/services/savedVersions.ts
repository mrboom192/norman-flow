import type { Settings } from "../analysis/types";
import type { DatasetFile } from "../store/useFlow";

/**
 * A saved version of the rankings, kept on this device (and downloadable as
 * a .json file). It holds the files the user added and the analysis
 * settings; the bundled base files ship with the app, so loading a version
 * adds its files to them and reruns the same deterministic analysis.
 */
export type SavedVersion = {
  id: string;
  name: string;
  /** ISO date and time it was saved. */
  savedAt: string;
  uploads: DatasetFile[];
  settings: Settings;
};

const marker = "norman-flow-saved-version";
const formatVersion = 1;

export function newVersionId() {
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** The name shown in lists, trimmed; empty names aren't allowed. */
export function cleanVersionName(name: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, 60);
}

/** "FY27 draft" → "Norman-Flow-FY27-draft.json" */
export function versionFileName(name: string) {
  const safe = cleanVersionName(name)
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `Norman-Flow-${safe || "saved-version"}.json`;
}

export function versionToFile(version: SavedVersion): Uint8Array {
  const json = JSON.stringify({ kind: marker, format: formatVersion, version });
  return new TextEncoder().encode(json);
}

/**
 * A downloaded saved-version file, or undefined if this file isn't one.
 * Throws with a plain message when it looks like one but can't be read.
 */
export function readVersionFile(file: {
  name: string;
  bytes: Uint8Array;
}): SavedVersion | undefined {
  if (!/\.json$/i.test(file.name)) return undefined;
  const text = new TextDecoder().decode(file.bytes);
  if (!text.includes(marker)) return undefined;
  let parsed: {
    kind?: string;
    format?: number;
    version?: Partial<SavedVersion>;
  };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${file.name} is damaged and can’t be opened.`);
  }
  const v = parsed.version;
  if (
    parsed.kind !== marker ||
    !v ||
    typeof v.name !== "string" ||
    !Array.isArray(v.uploads) ||
    !v.settings
  )
    throw new Error(`${file.name} isn’t a complete Norman Flow saved version.`);
  if ((parsed.format ?? 0) > formatVersion)
    throw new Error(
      `${file.name} was saved by a newer version of Norman Flow. Update the app to open it.`,
    );
  return {
    id: typeof v.id === "string" ? v.id : newVersionId(),
    name: cleanVersionName(v.name) || "Saved version",
    savedAt:
      typeof v.savedAt === "string" ? v.savedAt : new Date().toISOString(),
    uploads: v.uploads.map((f) => ({ ...f, source: "uploaded" as const })),
    settings: v.settings as Settings,
  };
}

export function formatSavedAt(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}
