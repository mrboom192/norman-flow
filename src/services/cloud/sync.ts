import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "../../analysis/types";
import type { DatasetFile } from "../../store/useFlow";
import { cleanVersionName, type SavedVersion } from "../savedVersions";

/**
 * Saved versions in the signed-in account (Supabase table
 * `saved_versions`, see supabase/schema.sql). Row-level security limits
 * every query to the signed-in user's own rows. Each row holds only the
 * version's name, date and JSON (added files and settings).
 */
export type VersionRow = {
  id: string;
  name: string;
  saved_at: string;
  data: { uploads: DatasetFile[]; settings: Settings };
};

const table = "saved_versions";

export function rowToVersion(row: VersionRow): SavedVersion {
  return {
    id: row.id,
    name: row.name,
    savedAt: row.saved_at,
    uploads: (row.data?.uploads ?? []).map((f) => ({
      ...f,
      source: "uploaded" as const,
    })),
    settings: row.data?.settings,
  };
}

function versionToRow(v: SavedVersion) {
  return {
    name: cleanVersionName(v.name) || "Saved version",
    saved_at: v.savedAt,
    data: { uploads: v.uploads, settings: v.settings },
  };
}

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export async function listCloudVersions(client: SupabaseClient) {
  const { data, error } = await client
    .from(table)
    .select("id, name, saved_at, data")
    .order("saved_at", { ascending: false });
  fail(error);
  return ((data ?? []) as VersionRow[]).map(rowToVersion);
}

/** Saves a version to the account; returns it with the account's id. */
export async function addCloudVersion(
  client: SupabaseClient,
  version: SavedVersion,
) {
  const { data, error } = await client
    .from(table)
    .insert(versionToRow(version))
    .select("id, name, saved_at, data")
    .single();
  fail(error);
  return rowToVersion(data as VersionRow);
}

export async function renameCloudVersion(
  client: SupabaseClient,
  id: string,
  name: string,
) {
  const { error } = await client
    .from(table)
    .update({ name: cleanVersionName(name) })
    .eq("id", id);
  fail(error);
}

export async function deleteCloudVersion(client: SupabaseClient, id: string) {
  const { error } = await client.from(table).delete().eq("id", id);
  fail(error);
}

/** Deletes the signed-in account and, with it, all of its saved versions. */
export async function deleteCloudAccount(client: SupabaseClient) {
  const { error } = await client.rpc("delete_my_account");
  fail(error);
}

/**
 * True when the Supabase project answers. Sign-in is hidden when it doesn't,
 * so a missing or broken project never blocks the app.
 */
export async function cloudReachable(
  url: string,
  key: string,
  timeoutMs = 5000,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, {
      headers: { apikey: key },
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Reads a magic link's tokens from a deep link (phones). */
export function tokensFromUrl(url: string) {
  const query = url.includes("#") ? url.split("#")[1] : url.split("?")[1];
  const params = new URLSearchParams(query ?? "");
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  return access_token && refresh_token
    ? { access_token, refresh_token }
    : undefined;
}
