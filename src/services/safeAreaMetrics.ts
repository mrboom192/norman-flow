// Phone apps: the safe area comes from the native module.
import { initialWindowMetrics, type Metrics } from "react-native-safe-area-context";

export function initialSafeArea(): Metrics | null {
  return initialWindowMetrics;
}
