// Menu → Update data → Import reports (City admins only): every import,
// newest first. Tapping one opens its full report (/import-report?id=…).
import { useFocusEffect, router } from "expo-router";
import { ChevronRight, FileSpreadsheet } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { summaryLine } from "../analysis/importReport";
import { AdminOnly } from "../components/AdminOnly";
import { InfoPage, InfoSection, Paragraph } from "../components/InfoPage";
import { TourSpot } from "../components/TourSpot";
import { T } from "../components/ui";
import { listImportReports, type ReportListItem, useImportReports } from "../services/importReports";
import { fonts, useTheme } from "../theme";

export default function ImportReports() {
  return (
    <AdminOnly title="Import reports">
      <ImportReportsPage />
    </AdminOnly>
  );
}

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
};

function ImportReportsPage() {
  const c = useTheme();
  const [items, setItems] = useState<ReportListItem[] | null>(null);
  const [error, setError] = useState("");
  const saveError = useImportReports((s) => s.saveError);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void listImportReports().then((r) => {
        if (!live) return;
        setItems(r.items);
        setError(r.error ?? "");
      });
      return () => {
        live = false;
      };
    }, []),
  );
  return (
    <InfoPage
      title="Import reports"
      intro="What happened to every row of each traffic count or crash file imported, with the row numbers from your file. Open one to see the rows not used and why, then fix your file and import it again."
    >
      <TourSpot id="import-reports-list">
        <InfoSection title={items ? `${items.length} import${items.length === 1 ? "" : "s"}` : "Loading…"} icon={null}>
          {!!saveError && (
            <T size={13} style={{ color: c.dangerText }} testID="import-reports-save-error">
              {saveError}
            </T>
          )}
          {!!error && (
            <T size={13} style={{ color: c.dangerText }} testID="import-reports-error">
              {error}
            </T>
          )}
          {items && !items.length && !error && (
            <Paragraph>No imports yet. Reports appear here after Add new data & re-rank.</Paragraph>
          )}
          {items?.map((r, i) => (
            <Pressable
              key={r.id}
              accessibilityRole="link"
              testID={`import-report-${r.id}`}
              onPress={() => router.push({ pathname: "/import-report", params: { id: r.id } })}
              style={{
                minHeight: 56,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 10,
                borderTopWidth: i ? 1 : 0,
                borderColor: c.divider,
              }}
            >
              <FileSpreadsheet size={20} color={c.ink} />
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} style={{ fontFamily: fonts.bold }}>
                  {r.fileName}
                </T>
                <T muted size={12}>
                  {[
                    r.kind === "counts" ? "Traffic counts" : "Crash reports",
                    when(r.importedAt),
                    r.importedBy ? `by ${r.importedBy}` : "",
                    r.local ? "on this device only" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </T>
                <T size={13}>{summaryLine(r.summary)}</T>
              </View>
              <ChevronRight size={20} color={c.muted} />
            </Pressable>
          ))}
        </InfoSection>
      </TourSpot>
    </InfoPage>
  );
}
