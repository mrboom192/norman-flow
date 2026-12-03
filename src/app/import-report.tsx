// One import report (City admins only): /import-report?id=<id>, or
// ?id=preview:<file name> for the import preview before Confirm.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import type { ImportReport } from "../analysis/importReport";
import { AdminOnly } from "../components/AdminOnly";
import { ImportReportView } from "../components/ImportReportView";
import { InfoPage, Paragraph } from "../components/InfoPage";
import { loadImportReport } from "../services/importReports";

export default function ImportReportScreen() {
  return (
    <AdminOnly title="Import report">
      <ReportPage />
    </AdminOnly>
  );
}

function ReportPage() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // The loaded report (or error) is kept with the id it belongs to, so a
  // new id shows "Loading…" until its own report arrives.
  const [loaded, setLoaded] = useState<{ id: string; report?: ImportReport; error?: string }>();
  useEffect(() => {
    if (!id) return;
    let live = true;
    loadImportReport(String(id)).then(
      (report) => live && setLoaded({ id: String(id), report }),
      (e) => live && setLoaded({ id: String(id), error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  const mine = loaded?.id === id ? loaded : undefined;
  const error = !id
    ? "No report was chosen. Open one from Menu → Update data → Import reports."
    : mine?.error;
  return (
    <InfoPage title="Import report">
      {mine?.report ? (
        <ImportReportView report={mine.report} />
      ) : (
        <Paragraph>{error || "Loading the report…"}</Paragraph>
      )}
    </InfoPage>
  );
}
