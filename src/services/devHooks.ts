// Development only: exposes the store, router and tour steps on `window` so
// browser audits can switch themes, roles and pages and check tour steps
// without clicking through the UI. Never runs in production builds
// (`__DEV__` is false there).
import { router } from "expo-router";
import { Platform } from "react-native";
import { getTourTarget } from "../components/tourTargets";
import { tourStepsFor } from "../config/tours";
import { tourAccessState, useFlow } from "../store/useFlow";

if (__DEV__ && Platform.OS === "web" && typeof window !== "undefined")
  Object.assign(window, {
    __flow: useFlow,
    __router: router,
    __tourTarget: getTourTarget,
    __tourSteps: (mode: Parameters<typeof tourStepsFor>[0]) =>
      tourStepsFor(mode, tourAccessState(useFlow.getState())),
  });
