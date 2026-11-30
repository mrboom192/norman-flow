// Phone or tablet? Native apps always are; on the web the browser's OS
// decides (iPhone, iPad including desktop-mode iPads, Android).
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { detectPlatform, type InstallEnv } from "./installPlatform";

/** Pure: true for iOS, iPadOS and Android browsers. */
export function isPhoneOrTabletEnv(env: InstallEnv) {
  const { os } = detectPlatform(env);
  return os === "ios" || os === "ipados" || os === "android";
}

const noop = () => () => {};
function webSnapshot() {
  if (typeof navigator === "undefined") return false;
  return isPhoneOrTabletEnv({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

/** True on a phone or tablet. False while pre-rendering the web page. */
export function useIsPhoneOrTablet() {
  return useSyncExternalStore(
    noop,
    () => (Platform.OS === "web" ? webSnapshot() : true),
    () => Platform.OS !== "web",
  );
}
