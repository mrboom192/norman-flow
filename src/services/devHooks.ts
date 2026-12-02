// Development only: exposes the store and router on `window` so browser
// audits can switch themes, roles and pages without clicking through the
// UI. Never runs in production builds (`__DEV__` is false there).
import { router } from "expo-router";
import { Platform } from "react-native";
import { useFlow } from "../store/useFlow";

if (__DEV__ && Platform.OS === "web" && typeof window !== "undefined")
  Object.assign(window, { __flow: useFlow, __router: router });
