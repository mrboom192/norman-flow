// Finalize data: admins publish their data as the official rankings for
// everyone, and every app and /landing picks it up.
//
// What's published: every file layered on the bundled FY26 data (the current
// official files plus the admin's own uploads), as <id>/dataset.json, and the
// /landing segment list as <id>/landing.json, in the private official-data
// bucket. Each device rebuilds the rankings from dataset.json with the same
// pipeline, so everyone sees exactly the admin's rankings. Publishing uploads
// both files, then one database call (publish_official_version) adds the
// version and makes it current; if anything fails nothing changes and the
// uploaded files are removed. SQL: supabase/migrations/20261203_official_data.sql.
//
// Everyone: on startup, when the app comes back to the foreground, every few
// minutes and on a realtime change, checkOfficial() compares the current
// version with the one this device has. A newer one is downloaded, checked
// and the rankings rebuilt before anything on screen changes; the files are
// saved with the rest of the app's data, so they work offline. A failed
// download or no connection keeps the last good version.
import { cleaningChoiceLines } from "./cleaningReport";
import { AppState, Platform } from "react-native";
import {
  type OfficialDataset,
  officialFormat,
  officialLabel,
  officialMarker,
  officialSummary,
  type OfficialSummary,
  landingSegmentsFrom,
  rankChangesByWard,
  readOfficialDataset,
} from "../analysis/officialData";
import { defaultSettings, runPipeline } from "../analysis/pipeline";
import { compareResults } from "../analysis/whatChanged";
import type { LandingSegment } from "../analysis/landing";
import {
  combine,
  type DatasetFile,
  isFoundation,
  isPersonalUpload,
  movesSince,
  type OfficialInfo,
  useFlow,
} from "../store/useFlow";
import { getSupabase } from "./cloud/client";
import { rankingCountYears } from "./dataset";

export const officialBucket = "official-data";
/** The original FY26 data's row (seeded by the SQL; never deleted). */
export const originalOfficialId = "00000000-0000-4000-8000-00000000f026";
export const originalLabel = "Original FY26 data";
/** How often an open app checks, besides realtime and coming back to the foreground. */
export const officialCheckMs = 4 * 60 * 1000;

export type OfficialRow = {
  id: string;
  created_at: string;
  created_by_name: string | null;
  label: string;
  summary: Partial<OfficialSummary>;
  files: string[];
  is_current: boolean;
  is_original: boolean;
  /** Why it was finalized (after the cooldown SQL; null before). */
  reason?: string | null;
};

export const toastText = (label: string) =>
  `New official data published: ${label}. Rankings updated.`;
/** After an admin switches everyone to an earlier version or the original. */
export const switchToastText = (label: string) => `Rankings updated to: ${label}`;

const infoOf = (row: Pick<OfficialRow, "id" | "label" | "created_at" | "is_original">): OfficialInfo => ({
  id: row.id,
  label: row.label,
  publishedAt: row.created_at,
  ...(row.is_original ? { isOriginal: true } : {}),
});

/** The official version these files carry (none: the bundled FY26 data). */
export function officialOf(files: DatasetFile[]) {
  return files.find((f) => f.source === "official")?.official;
}

const rawMessage = (e: unknown) =>
  e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
/** The database's message, with its 10-minute wait made readable. */
const message = (e: unknown) => cooldownText(rawMessage(e)) ?? rawMessage(e);

/** 10 minutes between official changes (enforced by the database). */
export const cooldownMinutes = 10;
/** A finalize or switch needs a short reason (3–200 characters). */
export const reasonMin = 3;
export const reasonMax = 200;
export const cleanReason = (r: string) => r.trim().slice(0, reasonMax);
export const reasonOk = (r: string) => {
  const n = r.trim().length;
  return n >= reasonMin && n <= reasonMax;
};

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** "The official rankings were just changed by chloe at 3:05 PM. You can change them again in 7 minutes." */
export function cooldownLine(by: string, at: string, minutes: number) {
  return `The official rankings were just changed by ${by} at ${clock(at)}. You can change them again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

/** The database's "cooldown:<name>|<UTC time>|<minutes>" as words (null: some other error). */
export function cooldownText(raw: string) {
  const m = /cooldown:([^|]*)\|([^|]+)\|(\d+)/.exec(raw);
  return m ? cooldownLine(m[1], m[2], Number(m[3])) : null;
}

/**
 * The last finalize or switch, if it was under 10 minutes ago (from the
 * versions and switches an admin already sees), with the minutes left.
 */
export function activeCooldown(
  versions: Pick<OfficialRow, "created_at" | "created_by_name" | "is_original">[],
  switches: Pick<OfficialSwitch, "switched_at" | "switched_by_name">[],
  now = Date.now(),
) {
  const changes = [
    ...versions.filter((v) => !v.is_original).map((v) => ({ at: v.created_at, by: v.created_by_name })),
    ...switches.map((x) => ({ at: x.switched_at, by: x.switched_by_name })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const last = changes[0];
  if (!last) return null;
  const leftMs = new Date(last.at).getTime() + cooldownMinutes * 60_000 - now;
  if (leftMs <= 0) return null;
  const minutes = Math.max(1, Math.ceil(leftMs / 60_000));
  return { by: last.by ?? "an admin", at: last.at, minutes, text: cooldownLine(last.by ?? "an admin", last.at, minutes) };
}

/**
 * Calls a function with the reason; before the cooldown SQL is run (no
 * function with a reason yet), calls the older one without it.
 */
async function rpcWithReason(
  supabase: NonNullable<ReturnType<typeof getSupabase>>,
  name: string,
  args: Record<string, unknown>,
  reason: string,
) {
  const res = await supabase.rpc(name, { ...args, p_reason: cleanReason(reason) });
  const e = res.error as { code?: string; message?: string } | null;
  if (e && (e.code === "PGRST202" || /could not find the function/i.test(e.message ?? "")))
    return supabase.rpc(name, args);
  return res;
}

function uuid() {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** A file as published: no preview rows, marked official. */
const asOfficial = (f: DatasetFile, info: OfficialInfo): DatasetFile => {
  const { raw, rawSheets, ...rest } = f;
  return { ...rest, source: "official", official: info, visible: true };
};

export type FinalizePlan = {
  id: string;
  label: string;
  publishedAt: string;
  /** The files to publish (marked official). */
  files: DatasetFile[];
  summary: OfficialSummary;
  landing: LandingSegment[];
};

/**
 * What Finalize data would publish, or null when this device has no uploads
 * of its own (nothing differs from the current official version). Ranked
 * with the default analysis settings (capacity presets and lane overrides
 * are personal what-ifs and aren't published).
 */
export function planFinalize(files: DatasetFile[]): FinalizePlan | null {
  if (!files.some(isPersonalUpload)) return null;
  const base = files.filter((f) => f.source === "base");
  const id = uuid();
  const publishedAt = new Date().toISOString();
  const baseYears = rankingCountYears(base);
  const allYears = rankingCountYears(files);
  const baseCrashYears = new Set(
    base.flatMap((f) => (f.data.crashPoints ?? []).map((p) => p.year)),
  );
  const lastBaseCrashYear = Math.max(0, ...baseCrashYears);
  const layered = files.filter((f) => f.source !== "base" && !f.referenceOnly);
  const crashYears = [
    ...new Set(
      layered.flatMap((f) => (f.data.crashPoints ?? []).map((p) => p.year)),
    ),
  ]
    .filter((y) => y > lastBaseCrashYear)
    .sort();
  const label = officialLabel(
    allYears.filter((y) => !baseYears.includes(y)),
    crashYears,
  );
  const info: OfficialInfo = { id, label, publishedAt };
  const published = layered.map((f) => asOfficial(f, info));
  const inputs = combine([...base, ...published]);
  const results = runPipeline(inputs, defaultSettings, publishedAt);
  const current = runPipeline(combine(files.filter(isFoundation)), defaultSettings, "");
  return {
    id,
    label,
    publishedAt,
    files: published,
    summary: { ...officialSummary(inputs, results, current, allYears), cleaning: cleaningChoiceLines(published) },
    landing: landingSegmentsFrom(inputs),
  };
}

/**
 * Whether this device's data differs from the current official version:
 * its own uploads change a rank, the crash records or the count years.
 */
export function differsFromOfficial(files: DatasetFile[]) {
  if (!files.some(isPersonalUpload)) return false;
  const foundation = files.filter((f) => isFoundation(f) || f.referenceOnly);
  const now = runPipeline(combine(files), defaultSettings, "");
  const official = runPipeline(combine(foundation), defaultSettings, "");
  if (Object.values(rankChangesByWard(official, now)).some((n) => n > 0)) return true;
  if ((combine(files).crashPoints?.length ?? 0) !== (combine(foundation).crashPoints?.length ?? 0))
    return true;
  return rankingCountYears(files).join() !== rankingCountYears(foundation).join();
}

/**
 * Puts a version's files in place of the current official ones, rebuilding
 * the rankings first: if that fails, nothing on screen changes (throws).
 * `keepPersonal: false` drops this device's own uploads (after it published them).
 */
export function applyOfficial(
  info: OfficialInfo,
  officialFiles: DatasetFile[],
  {
    keepPersonal = true,
    toast = false,
  }: { keepPersonal?: boolean; toast?: boolean | string } = {},
) {
  const st = useFlow.getState();
  const files = [
    ...st.files.filter((f) => f.source === "base" || f.referenceOnly),
    ...officialFiles.map((f) => ({ ...f, source: "official" as const, official: info })),
    ...(keepPersonal ? st.files.filter(isPersonalUpload) : []),
  ];
  const results = runPipeline(combine(files), st.settings, new Date().toISOString());
  useFlow.setState({
    files,
    results,
    officialVersion: info,
    ...(st.results
      ? {
          ...movesSince(st.results, results),
          lastChange: compareResults(st.results, results, `Official data: ${info.label}`),
        }
      : {}),
    // Compare versions and loaded saved versions start over on new data.
    activeVersionId: keepPersonal ? st.activeVersionId : null,
    officialToast:
      typeof toast === "string" ? toast : toast ? toastText(info.label) : st.officialToast,
  });
}

/** Downloads and checks a version's dataset (null for the original FY26 data). */
async function downloadDataset(row: Pick<OfficialRow, "id" | "files" | "is_original">) {
  if (row.is_original) return [];
  const supabase = getSupabase();
  if (!supabase) throw new Error("Sign-in isn’t set up.");
  const path = row.files.find((f) => f.endsWith("/dataset.json"));
  if (!path) throw new Error("This version has no data file.");
  const { data, error } = await supabase.storage.from(officialBucket).download(path);
  if (error || !data) throw new Error(message(error ?? "Download failed."));
  return readOfficialDataset<DatasetFile>(await data.text(), row.id).files;
}

/** The current version's row, or null (offline, not set up, or the SQL not run). */
export async function currentOfficialRow(): Promise<OfficialRow | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("official_versions")
    .select("id, created_at, created_by_name, label, summary, files, is_current, is_original")
    .eq("is_current", true)
    .maybeSingle();
  if (error || !data) return null;
  return data as OfficialRow;
}

let checking: Promise<boolean> | null = null;
/**
 * Switches to the current official version when it differs from this
 * device's. Returns true when it switched. Never throws: on any problem the
 * last good version stays.
 */
export function checkOfficial({ toast = true }: { toast?: boolean } = {}) {
  checking ??= (async () => {
    try {
      const st = useFlow.getState();
      if (!st.hydrated || !st.results || !st.online) return false;
      const row = await currentOfficialRow();
      if (!row) return false;
      const known = st.officialVersion ?? officialOf(st.files) ?? null;
      if (known?.id === row.id) return false;
      // A device that never synced already has the original FY26 data.
      if (!known && row.is_original) {
        useFlow.setState({ officialVersion: infoOf(row) });
        return false;
      }
      const files = await downloadDataset(row);
      // An older version (or the original) made official again: a switch.
      const switched =
        row.is_original ||
        (!!known && Date.parse(row.created_at) < Date.parse(known.publishedAt));
      applyOfficial(infoOf(row), files, {
        toast: toast && (switched ? switchToastText(row.label) : true),
      });
      return true;
    } catch (e) {
      console.warn("Official data not updated:", message(e));
      return false;
    } finally {
      checking = null;
    }
  })();
  return checking;
}

/**
 * Finalize data: uploads the plan's files to a new folder, then publishes
 * the version in one database call. If any step fails, the uploaded files
 * are removed and nothing changes (throws with the reason). On success this
 * device switches to the new official data, and its own uploads (now
 * official) are cleared.
 */
export async function finalizeData(plan: FinalizePlan, reason: string) {
  if (!reasonOk(reason)) throw new Error("Nothing was published: add a short reason.");
  const supabase = getSupabase();
  if (!supabase) throw new Error("Sign-in isn’t set up, so nothing was published.");
  if (!useFlow.getState().online)
    throw new Error("You’re offline, so nothing was published.");
  const dataset: OfficialDataset<DatasetFile> = {
    marker: officialMarker,
    format: officialFormat,
    id: plan.id,
    label: plan.label,
    publishedAt: plan.publishedAt,
    files: plan.files,
  };
  const uploads: [string, string][] = [
    [`${plan.id}/dataset.json`, JSON.stringify(dataset)],
    [`${plan.id}/landing.json`, JSON.stringify({ id: plan.id, label: plan.label, publishedAt: plan.publishedAt, segments: plan.landing })],
  ];
  const done: string[] = [];
  try {
    for (const [path, body] of uploads) {
      const { error } = await supabase.storage
        .from(officialBucket)
        .upload(path, new TextEncoder().encode(body), {
          contentType: "application/json",
          upsert: false,
        });
      if (error) throw error;
      done.push(path);
    }
    const { error } = await rpcWithReason(
      supabase,
      "publish_official_version",
      {
        p_id: plan.id,
        p_label: plan.label,
        p_summary: plan.summary,
        p_files: uploads.map(([p]) => p),
      },
      reason,
    );
    if (error) throw error;
  } catch (e) {
    if (done.length)
      await supabase.storage.from(officialBucket).remove(done).catch(() => undefined);
    throw new Error(`Nothing was published: ${message(e)}`);
  }
  applyOfficial(
    { id: plan.id, label: plan.label, publishedAt: plan.publishedAt },
    plan.files,
    { keepPersonal: false },
  );
}

/** Every version, newest first (admins; others only get the current one). */
export async function listOfficialVersions(): Promise<OfficialRow[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const columns = "id, created_at, created_by_name, label, summary, files, is_current, is_original";
  // With the reason when the cooldown SQL has been run; without it before.
  let res: { data: unknown[] | null; error: { message: string } | null } = await supabase
    .from("official_versions")
    .select(`${columns}, reason`)
    .order("created_at", { ascending: false });
  if (res.error)
    res = await supabase.from("official_versions").select(columns).order("created_at", { ascending: false });
  if (res.error) throw new Error(message(res.error));
  return (res.data ?? []) as OfficialRow[];
}

/** Makes an earlier version (or the original FY26 data) official again. */
export async function makeOfficial(id: string, reason: string) {
  if (!reasonOk(reason)) throw new Error("Nothing was changed: add a short reason.");
  const supabase = getSupabase();
  if (!supabase) throw new Error("Sign-in isn’t set up.");
  if (!useFlow.getState().online)
    throw new Error("You’re offline, so nothing was changed.");
  // One database call: switches and records who did it, or changes nothing.
  const { error } = await rpcWithReason(supabase, "set_official_version", { p_id: id }, reason);
  if (error) throw new Error(`Nothing was changed: ${message(error)}`);
  // This device switches too, with the same toast everyone gets.
  await checkOfficial({ toast: true });
}

/** A switch recorded by the database (who made which version official, when). */
export type OfficialSwitch = {
  switched_at: string;
  switched_by_name: string | null;
  from_label: string | null;
  to_version_id: string;
  to_label: string;
  is_revert_to_original: boolean;
  reason?: string | null;
};

/** Every switch, newest first (admins; empty before the switches SQL is run). */
export async function listOfficialSwitches(): Promise<OfficialSwitch[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  try {
    const columns = "switched_at, switched_by_name, from_label, to_version_id, to_label, is_revert_to_original";
    const read = (cols: string) =>
      supabase.from("official_switches").select(cols).order("switched_at", { ascending: false }).limit(50);
    let res = await read(`${columns}, reason`);
    if (res.error) res = await read(columns);
    return res.error ? [] : ((res.data ?? []) as unknown as OfficialSwitch[]);
  } catch {
    return [];
  }
}

/** "Reverted to Original FY26 data by chloe on Dec 3, 2026". */
export function switchLine(s: OfficialSwitch) {
  const when = new Date(s.switched_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const why = s.reason ? ` · “${s.reason}”` : "";
  return `${s.is_revert_to_original ? "Reverted to" : "Made official again:"} ${s.to_label} by ${s.switched_by_name ?? "an admin"} on ${when}${why}`;
}

export type SwitchPlan = {
  from: { label: string; publishedAt: string; by: string | null };
  to: OfficialRow;
  /** What changes for everyone: current official → the version switched to. */
  summary: OfficialSummary;
};

/**
 * What switching everyone to `target` would change: its data is downloaded
 * and ranked first (throws if that fails, so nothing changes), then compared
 * with the current official data, like Finalize's summary.
 */
export async function planSwitch(
  target: OfficialRow,
  current: OfficialRow | null,
): Promise<SwitchPlan> {
  const st = useFlow.getState();
  const base = st.files.filter((f) => f.source === "base" || f.referenceOnly);
  const targetFiles = (await downloadDataset(target)).map((f) =>
    asOfficial(f, infoOf(target)),
  );
  const nowInputs = combine(st.files.filter((f) => isFoundation(f) || f.referenceOnly));
  const nowResults = runPipeline(nowInputs, defaultSettings, "");
  const toFiles = [...base, ...targetFiles];
  const toInputs = combine(toFiles);
  const toResults = runPipeline(toInputs, defaultSettings, "");
  return {
    from: {
      label: current?.label ?? originalLabel,
      publishedAt: current?.created_at ?? "",
      by: current?.created_by_name ?? null,
    },
    to: target,
    summary: officialSummary(toInputs, toResults, nowResults, rankingCountYears(toFiles)),
  };
}

/**
 * Keeps an open app current: realtime changes, coming back to the
 * foreground, and a check every few minutes. Returns the cleanup.
 */
export function watchOfficial() {
  const check = () => void checkOfficial();
  const supabase = getSupabase();
  const channel = supabase
    ?.channel("official-versions")
    .on(
      "postgres_changes" as never,
      { event: "*", schema: "public", table: "official_versions" },
      check,
    )
    .subscribe();
  const timer = setInterval(check, officialCheckMs);
  let stopForeground = () => {};
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    stopForeground = () => document.removeEventListener("visibilitychange", onVisible);
  } else {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    stopForeground = () => sub.remove();
  }
  return () => {
    clearInterval(timer);
    stopForeground();
    if (channel) void supabase?.removeChannel(channel);
  };
}

/**
 * For /landing (no app data loaded): the current official version's segment
 * list, or null for the original FY26 data or on any problem.
 */
export type OfficialLanding = {
  id: string;
  label: string;
  publishedAt: string;
  segments: LandingSegment[];
};
/**
 * "original": the original FY26 data is official (use the bundled lists);
 * null: couldn't check (offline, not set up, a bad file), so keep what's shown.
 */
export async function fetchOfficialLanding(): Promise<OfficialLanding | "original" | null> {
  const row = await currentOfficialRow();
  if (!row) return null;
  if (row.is_original) return "original";
  const supabase = getSupabase();
  const path = row.files.find((f) => f.endsWith("/landing.json"));
  if (!supabase || !path) return null;
  const { data, error } = await supabase.storage.from(officialBucket).download(path);
  if (error || !data) return null;
  let parsed: { id: string; segments: LandingSegment[] };
  try {
    parsed = JSON.parse(await data.text());
  } catch {
    return null;
  }
  if (parsed?.id !== row.id || !Array.isArray(parsed.segments) || !parsed.segments.length) return null;
  return { id: row.id, label: row.label, publishedAt: row.created_at, segments: parsed.segments };
}

/** For uploads on /landing: the current official files to layer on the bundled data. */
export async function fetchOfficialFiles(): Promise<DatasetFile[]> {
  try {
    const row = await currentOfficialRow();
    if (!row || row.is_original) return [];
    const info = infoOf(row);
    return (await downloadDataset(row)).map((f) => ({ ...f, source: "official" as const, official: info }));
  } catch {
    return [];
  }
}

export { originalLabel as originalOfficialLabel };
