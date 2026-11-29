// A bar list of police-recorded crash reasons: label exactly as recorded,
// count and share of crashes, highest first. Used by the Crash reasons page
// and the road detail page.
import { View } from "react-native";
import type { ReasonRow } from "../analysis/crashReasons";
import { fonts, useTheme } from "../theme";
import { ChartAlt } from "./ChartAlt";
import { T } from "./ui";

const percent = (share: number) =>
  share >= 0.1
    ? `${(share * 100).toFixed(0)}%`
    : `${(share * 100).toFixed(1)}%`;

export function ReasonBars({ rows }: { rows: ReasonRow[] }) {
  const c = useTheme();
  const top = rows[0]?.count ?? 1;
  const summary = `Most recorded reasons: ${rows
    .slice(0, 3)
    .map((r) => `${r.label} ${r.count.toLocaleString()} (${percent(r.share)})`)
    .join(", ")}${rows.length > 3 ? `, and ${rows.length - 3} more` : ""}.`;
  return (
    <ChartAlt
      name="reasons chart"
      summary={summary}
      table={{
        columns: ["Reason", "Crashes", "Share"],
        rows: rows.map((r) => [
          r.label,
          r.count.toLocaleString(),
          percent(r.share),
        ]),
      }}
    >
      <View style={{ gap: 10 }}>
        {rows.map((r) => (
          <View
            key={r.label}
            accessible
            accessibilityRole="group"
            accessibilityLabel={`${r.label}: ${r.count.toLocaleString()} crashes, ${percent(r.share)}`}
            style={{ gap: 4 }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 10,
              }}
            >
              <T size={14} style={{ flex: 1, fontFamily: fonts.medium }}>
                {r.label}
              </T>
              <T size={13} style={{ fontFamily: fonts.bold }}>
                {r.count.toLocaleString()}
              </T>
              <T muted size={12} style={{ minWidth: 44, textAlign: "right" }}>
                {percent(r.share)}
              </T>
            </View>
            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: c.dataSurface,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${Math.max(1, (r.count / top) * 100)}%`,
                  height: "100%",
                  borderRadius: 4,
                  backgroundColor: c.primaryText,
                }}
              />
            </View>
          </View>
        ))}
      </View>
    </ChartAlt>
  );
}
