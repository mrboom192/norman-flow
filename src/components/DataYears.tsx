// "Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026": which years the loaded
// data covers. Count years and crash dates are different data, so they're
// always named apart (src/analysis/dataYears.ts).
import { CalendarRange } from "lucide-react-native";
import { useMemo } from "react";
import { countYearsLong, crashRangeText } from "../analysis/dataYears";
import { crashDatesOf, rankingCountYears, rankingYearsLabel } from "../services/dataset";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";
import { Row, T } from "./ui";

export function useDataYears() {
  const files = useFlow((s) => s.files);
  return useMemo(() => rankingYearsLabel(files), [files]);
}

/**
 * A small muted line with the data years, with room for the count:
 * "Traffic counts, 5 count years: FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026".
 */
export function DataYearsLine() {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const label = useMemo(
    () =>
      `Traffic counts, ${countYearsLong(rankingCountYears(files))} · Crashes ${crashRangeText(crashDatesOf(files))}`,
    [files],
  );
  return (
    <Row style={{ justifyContent: "flex-start", gap: 8 }}>
      <CalendarRange size={16} strokeWidth={2} color={c.muted} />
      <T muted size={13} style={{ flex: 1 }} testID="data-years">
        {label}
      </T>
    </Row>
  );
}
