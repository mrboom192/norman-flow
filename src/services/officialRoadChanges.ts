// Official road changes: a road type change a City admin made official, so
// everyone sees it ("Official road change"). Stored in Supabase
// (supabase/migrations/20261208_official_road_changes.sql): everyone reads,
// only admins publish or remove through two functions that need a reason
// and share the official rankings' 10-minute wait. People's own changes are
// what-ifs on their device and never reach the server.
import { AppState, Platform } from "react-native";
import { oneWayKey } from "../analysis/roadChanges";
import type { RoadChange } from "../analysis/types";
import { useFlow } from "../store/useFlow";
import { getSupabase } from "./cloud/client";
import { cooldownText, reasonOk } from "./officialData";

export type OfficialRoadChangeRow = {
  id: string;
  segment_id: string;
  road_type: string;
  lanes: number | null;
  change_reason: string | null;
  start_date: string | null;
  end_date: string | null;
  reason: string;
  published_by_name: string | null;
  published_at: string;
  removed_at: string | null;
  removed_by_name: string | null;
  remove_reason: string | null;
};

const columns =
  "id, segment_id, road_type, lanes, change_reason, start_date, end_date, reason, published_by_name, published_at, removed_at, removed_by_name, remove_reason";

/** The active rows as road changes by segment (pure). */
export function rowsToChanges(rows: OfficialRoadChangeRow[]): Record<string, RoadChange> {
  const out: Record<string, RoadChange> = {};
  for (const r of rows) {
    if (r.removed_at) continue;
    const change: RoadChange = { type: r.road_type, officialId: r.id, publishReason: r.reason, publishedAt: r.published_at };
    if (r.lanes) change.lanes = r.lanes;
    if (r.change_reason) change.reason = r.change_reason;
    if (r.start_date) change.start = r.start_date;
    if (r.end_date) change.end = r.end_date;
    if (r.published_by_name) change.publishedBy = r.published_by_name;
    out[r.segment_id] = change;
  }
  return out;
}

/** "Made official by chloe on Dec 4, 2026: Construction checked". */
export function historyLine(r: OfficialRoadChangeRow) {
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const made = `Made official by ${r.published_by_name ?? "an admin"} on ${day(r.published_at)}: ${r.reason}`;
  return r.removed_at
    ? `${made}. Removed by ${r.removed_by_name ?? "an admin"} on ${day(r.removed_at)}: ${r.remove_reason ?? ""}`
    : made;
}

const missingTable = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";
const errorText = (e: { message?: string } | null) => {
  const raw = e?.message ?? "Unknown error";
  return cooldownText(raw) ?? raw;
};

/** Every official road change, active and past (newest first). Empty without the server. */
export async function listOfficialRoadChanges(): Promise<OfficialRoadChangeRow[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("official_road_changes")
    .select(columns)
    .order("published_at", { ascending: false });
  if (error) {
    if (missingTable(error)) return [];
    throw new Error(errorText(error));
  }
  return (data ?? []) as OfficialRoadChangeRow[];
}

/** Loads the active official changes into the app (reruns only if they differ). */
export async function checkOfficialRoadChanges() {
  try {
    const rows = await listOfficialRoadChanges();
    useFlow.getState().setOfficialRoadChanges(rowsToChanges(rows));
    return rows;
  } catch {
    // Offline or not set up: keep what's on the device.
    return null;
  }
}

/** Keeps open apps in step (realtime, coming back to the app, every 4 minutes). */
export function watchOfficialRoadChanges() {
  const check = () => void checkOfficialRoadChanges();
  const supabase = getSupabase();
  const channel = supabase
    ?.channel("official-road-changes")
    .on("postgres_changes" as never, { event: "*", schema: "public", table: "official_road_changes" }, check)
    .subscribe();
  const timer = setInterval(check, 4 * 60_000);
  let stop = () => {};
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    stop = () => document.removeEventListener("visibilitychange", onVisible);
  } else {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    stop = () => sub.remove();
  }
  return () => {
    clearInterval(timer);
    stop();
    if (channel) void supabase?.removeChannel(channel);
  };
}

const ready = () => {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Sign-in isn’t set up.");
  if (!useFlow.getState().online) throw new Error("You’re offline, so nothing was changed.");
  return supabase;
};

/** Admins: make a road change official for everyone (the server checks admin, reason and the wait). */
export async function publishRoadChange(segmentId: string, change: RoadChange, reason: string) {
  if (!reasonOk(reason)) throw new Error("Nothing was changed: add a short reason.");
  const supabase = ready();
  const { error } = await supabase.rpc("publish_road_change", {
    p_segment_id: segmentId,
    p_road_type: change.type,
    // The table only takes a lane count for one-way streets.
    p_lanes: change.type === oneWayKey ? (change.lanes ?? null) : null,
    p_change_reason: change.reason ?? null,
    p_start: change.start || null,
    p_end: change.end || null,
    p_reason: reason.trim(),
  });
  if (error) throw new Error(`Nothing was changed: ${errorText(error)}`);
  // Now official: this device's own copy of the same change isn't needed.
  const state = useFlow.getState();
  if (state.settings.roadChanges?.[segmentId]) {
    const roadChanges = { ...state.settings.roadChanges };
    delete roadChanges[segmentId];
    useFlow.setState({ settings: { ...state.settings, roadChanges } });
  }
  await checkOfficialRoadChanges();
}

/** Admins: stop an official road change (kept as history). */
export async function removeOfficialRoadChange(id: string, reason: string) {
  if (!reasonOk(reason)) throw new Error("Nothing was changed: add a short reason.");
  const supabase = ready();
  const { error } = await supabase.rpc("remove_official_road_change", { p_id: id, p_reason: reason.trim() });
  if (error) throw new Error(`Nothing was changed: ${errorText(error)}`);
  await checkOfficialRoadChanges();
}
