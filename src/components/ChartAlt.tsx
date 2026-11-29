// A text alternative for every chart: a one-line summary (shown, and read by
// screen readers) and a "View as table" toggle that swaps the chart for a
// plain table of the same numbers.
import { Table2, ChartColumn } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";
import { fonts, useTheme } from "../theme";
import { nativeLabel, T } from "./ui";

export type ChartTable = { columns: string[]; rows: string[][] };

export function ChartAlt({
  summary,
  table,
  children,
  name = "chart",
}: {
  summary: string;
  table: ChartTable;
  children: ReactNode;
  /** What the chart is, for the toggle's label ("V/C chart"). */
  name?: string;
}) {
  const c = useTheme();
  const [asTable, setAsTable] = useState(false);
  const Icon = asTable ? ChartColumn : Table2;
  return (
    <View style={{ gap: 8 }}>
      <T muted size={12} style={{ lineHeight: 18 }}>
        {summary}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nativeLabel(
          asTable ? `View ${name} as a chart` : `View ${name} as a table`,
        )}
        accessibilityState={{ expanded: asTable }}
        onPress={() => setAsTable(!asTable)}
        style={({ pressed }) => ({
          alignSelf: "flex-start",
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 12,
          borderRadius: 22,
          borderWidth: 1,
          borderColor: c.inputBorder,
          backgroundColor: c.surface,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon size={16} color={c.ink} />
        <T size={13} style={{ fontFamily: fonts.bold }}>
          {asTable ? "View as chart" : "View as table"}
        </T>
      </Pressable>
      {asTable ? <DataTable table={table} /> : children}
    </View>
  );
}

/** A simple table; each row reads as "column: value, …" to screen readers. */
export function DataTable({ table }: { table: ChartTable }) {
  const c = useTheme();
  return (
    <View
      style={{
        borderRadius: 14,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          backgroundColor: c.dataSurface,
          paddingHorizontal: 10,
          paddingVertical: 8,
          gap: 8,
        }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {table.columns.map((col, i) => (
          <T
            key={col}
            size={12}
            style={{
              flex: i === 0 ? 2 : 1,
              fontFamily: fonts.bold,
              textAlign: i === 0 ? "left" : "right",
            }}
          >
            {col}
          </T>
        ))}
      </View>
      {table.rows.map((row, r) => (
        <View
          key={r}
          accessible
          accessibilityRole="group"
          accessibilityLabel={row
            .map((cell, i) => `${table.columns[i]}: ${cell}`)
            .join(", ")}
          style={{
            flexDirection: "row",
            paddingHorizontal: 10,
            paddingVertical: 8,
            gap: 8,
            borderTopWidth: 1,
            borderColor: c.divider,
          }}
        >
          {row.map((cell, i) => (
            <T
              key={i}
              size={13}
              style={{
                flex: i === 0 ? 2 : 1,
                textAlign: i === 0 ? "left" : "right",
                fontFamily: i === 0 ? fonts.medium : fonts.number,
              }}
            >
              {cell}
            </T>
          ))}
        </View>
      ))}
    </View>
  );
}
