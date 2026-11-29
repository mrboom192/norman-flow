import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { useFlow } from "../../store/useFlow";
import { cleanVersionName, newVersionId } from "../savedVersions";
import { authRedirectUrl, getSupabase } from "./client";
import { cloudConfig, cloudConfigured } from "./config";
import {
  addCloudVersion,
  cloudReachable,
  deleteCloudAccount,
  deleteCloudVersion,
  listCloudVersions,
  renameCloudVersion,
  tokensFromUrl,
} from "./sync";

let started = false;

/**
 * Starts optional sign-in, once, from the root layout. Does nothing without
 * Supabase settings; if the project doesn't answer, sign-in stays hidden and
 * the app keeps working on this device only.
 */
export async function startCloud() {
  if (started || !cloudConfigured) return;
  started = true;
  if (!(await cloudReachable(cloudConfig.url, cloudConfig.key))) return;
  const client = getSupabase();
  if (!client) return;
  useFlow.setState({ cloudAvailable: true });

  client.auth.onAuthStateChange((_event, session) => {
    const user = session?.user;
    const current = useFlow.getState().cloudUser;
    if (user?.id === current?.id) return;
    if (user) {
      useFlow.setState({
        cloudUser: { id: user.id, email: user.email ?? "" },
      });
      void refreshCloudVersions();
    } else {
      // Signed out: forget the account's cached versions on this device.
      useFlow.setState({ cloudUser: null, cloudVersions: [] });
    }
  });

  // Phones: magic links come back as deep links (normanflow://menu#…).
  if (Platform.OS !== "web") {
    const handle = (url: string | null) => {
      const tokens = url ? tokensFromUrl(url) : undefined;
      if (tokens) void client.auth.setSession(tokens);
    };
    handle(await Linking.getInitialURL());
    Linking.addEventListener("url", ({ url }) => handle(url));
  }
}

/** Emails a one-time sign-in link (no password). */
export async function sendSignInLink(email: string) {
  const client = getSupabase();
  if (!client) throw new Error("Sign-in isn’t available right now.");
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: authRedirectUrl() },
  });
  if (error) throw new Error(error.message);
}

export async function signOut() {
  await getSupabase()?.auth.signOut();
  useFlow.setState({ cloudUser: null, cloudVersions: [] });
}

export async function refreshCloudVersions() {
  const client = getSupabase();
  if (!client || !useFlow.getState().cloudUser) return;
  useFlow.setState({ cloudVersions: await listCloudVersions(client) });
}

function requireClient() {
  const client = getSupabase();
  if (!client || !useFlow.getState().cloudUser)
    throw new Error("Sign in to use account versions.");
  return client;
}

/** Saves the current rankings to the account under a name. */
export async function saveToCloud(name: string) {
  const client = requireClient();
  const state = useFlow.getState();
  const saved = await addCloudVersion(client, {
    id: newVersionId(),
    name: cleanVersionName(name) || "Saved version",
    savedAt: new Date().toISOString(),
    uploads: state.files.filter((f) => f.source !== "base"),
    settings: state.settings,
  });
  useFlow.setState((s) => ({
    cloudVersions: [saved, ...s.cloudVersions],
    activeVersionId: saved.id,
  }));
  return saved;
}

export async function renameInCloud(id: string, name: string) {
  await renameCloudVersion(requireClient(), id, name);
  useFlow.setState((s) => ({
    cloudVersions: s.cloudVersions.map((v) =>
      v.id === id ? { ...v, name: cleanVersionName(name) } : v,
    ),
  }));
}

export async function deleteFromCloud(id: string) {
  await deleteCloudVersion(requireClient(), id);
  useFlow.setState((s) => ({
    cloudVersions: s.cloudVersions.filter((v) => v.id !== id),
    activeVersionId: s.activeVersionId === id ? null : s.activeVersionId,
  }));
}

/** Copies this device's saved versions into the account (first sign-in). */
export async function copyDeviceVersionsToCloud() {
  const client = requireClient();
  const local = useFlow.getState().savedVersions;
  for (const version of [...local].reverse())
    await addCloudVersion(client, version);
  await refreshCloudVersions();
}

/** Marks this account as asked, whether they chose Copy or Not now. */
export function markCopyAsked() {
  const user = useFlow.getState().cloudUser;
  if (user)
    useFlow.setState((s) => ({
      cloudCopyAsked: { ...s.cloudCopyAsked, [user.id]: true },
    }));
}

/** Deletes the account and its saved versions, then signs out. */
export async function deleteAccount() {
  const client = requireClient();
  const cloudIds = new Set(useFlow.getState().cloudVersions.map((v) => v.id));
  await deleteCloudAccount(client);
  await client.auth.signOut().catch(() => {});
  useFlow.setState((s) => ({
    cloudUser: null,
    cloudVersions: [],
    activeVersionId:
      s.activeVersionId && cloudIds.has(s.activeVersionId)
        ? null
        : s.activeVersionId,
  }));
}
