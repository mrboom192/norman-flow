// Online or offline, for the "Offline: showing saved data." banner and the
// friendly message on anything that needs the internet (signing in, syncing
// saved versions, Google map tiles, opening links). Everything else keeps
// working from the data already on the device.
import * as Network from "expo-network";
import * as WebBrowser from "expo-web-browser";
import { Linking, Platform } from "react-native";
import { useFlow } from "../store/useFlow";

export const offlineMessage =
  "Needs an internet connection. Try again when you’re back online.";

let started = false;

/** Keeps `online` in the store up to date. Called once by the root layout. */
export function startNetworkWatch() {
  if (started) return;
  started = true;
  const set = (online: boolean) => {
    if (useFlow.getState().online !== online) useFlow.setState({ online });
  };
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return;
    set(navigator.onLine !== false);
    window.addEventListener("online", () => set(true));
    window.addEventListener("offline", () => set(false));
    return;
  }
  const apply = (s: Network.NetworkState) =>
    set(s.isConnected !== false && s.isInternetReachable !== false);
  Network.getNetworkStateAsync().then(apply).catch(() => {});
  Network.addNetworkStateListener(apply);
}

export const isOnline = () => useFlow.getState().online;

/** Shows the friendly message briefly (under the offline banner). */
export function showOfflineMessage() {
  useFlow.setState({ offlineNotice: Date.now() });
}

/** Throws the friendly message when offline (for sign-in and syncing). */
export function requireOnline() {
  if (!isOnline()) throw new Error(offlineMessage);
}

/**
 * Opens a web link (in the browser, or the in-app browser on phones), or
 * shows the friendly message when offline. Returns false when it didn't open.
 */
export function openExternal(url: string, inApp = true) {
  if (!isOnline()) {
    showOfflineMessage();
    return false;
  }
  if (Platform.OS === "web") window.open(url, "_blank", "noopener,noreferrer");
  else if (inApp) void WebBrowser.openBrowserAsync(url);
  else void Linking.openURL(url);
  return true;
}
