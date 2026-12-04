// One import report: the file, when and who, the totals, Download Excel /
// CSV, then Used and each reason as a list of rows with the row number from
// the admin's own file. `sample` is the tours' read-only copy (labeled
// Sample, buttons off).
import { Download, FileSpreadsheet } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  type Cell,
  type ImportReport,
  type ReportTable,
  reportSummary,
  rowColumn,
  summaryLine,
} from "../analysis/importReport";
import { recordChoiceText } from "../analysis/cleaning";
import { downloadReportCsv, downloadReportExcel } from "../services/importReports";
import { fonts, useTheme } from "../theme";
import { Collapsible, SectionToggle } from "./Collapsible";
import { InfoSection } from "./InfoPage";
import { Button, FullSection, T } from "./ui";

const n = (x: number) => x.toLocaleString("en-US");
const page = 25;

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
};

/** One row as a line: "Row 12 · #2025-1234 · 2025-01-20 · Lindsey St × Berry Rd". */
export function rowLine(g: ReportTable, row: Cell[]) {
  const at = (name: string) => {
    const i = g.columns.indexOf(name);
    return i >= 0 ? String(row[i] ?? "").trim() : "";
  };
  const parts = at("Accident number")
    ? [
        at("Accident number") && `#${at("Accident number")}`,
        at("Date"),
        [at("Street"), at("Cross street")].filter(Boolean).join(" × "),
        at("At / From") && /from/i.test(at("At / From"))
          ? `${at("Distance (ft)") || "?"} ft ${at("Direction").replace(/^Direction/, "").toLowerCase()}`
          : "",
      ]
    : [
        at("Count location (Loc ID)") && `Loc ${at("Count location (Loc ID)")}`,
        `${at("Road")}${at("From") || at("To") ? ` (${at("From")} → ${at("To")})` : ""}`,
        at("Volume") && `${at("Volume")}${/vpd/i.test(at("Volume")) ? "" : " vpd"}`,
      ];
  return [`Row ${row[0]}`, ...parts.filter(Boolean)].join(" · ");
}

function Group({ g, startOpen, testID }: { g: ReportTable; startOpen: boolean; testID: string }) {
  const c = useTheme();
  const [open, setOpen] = useState(startOpen);
  const [shown, setShown] = useState(page);
  const seg = g.columns.indexOf("Segment");
  const detail = g.columns.indexOf("Detail");
  const used = g.columns.indexOf("Volume used");
  return (
    <View style={{ gap: 6 }} testID={testID}>
      <SectionToggle open={open} onToggle={() => setOpen((x) => !x)} label={`${g.title}, ${g.rows.length} rows`}>
        <T heading size={17} style={{ flex: 1 }}>
          {`${g.title} · ${n(g.rows.length)}`}
        </T>
      </SectionToggle>
      <Collapsible open={open}>
        <View style={{ gap: 8 }}>
          <T muted size={13}>
            {g.note}
          </T>
          {g.rows.slice(0, shown).map((row, i) => (
            <View
              key={`${row[0]}-${i}`}
              style={{ gap: 2, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderColor: c.divider }}
            >
              <T size={13} style={{ fontFamily: fonts.medium }} testID={`${testID}-row`}>
                {rowLine(g, row)}
              </T>
              {(seg >= 0 && row[seg]) || (detail >= 0 && row[detail]) || (used >= 0 && row[used]) ? (
                <T muted size={12}>
                  {[
                    seg >= 0 && row[seg] ? `→ ${row[seg]}` : "",
                    used >= 0 && row[used] !== "" ? `${n(Number(row[used]))} vpd used` : "",
                    detail >= 0 ? String(row[detail] ?? "") : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </T>
              ) : null}
            </View>
          ))}
          {g.rows.length > shown && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setShown((x) => x + page * 4)}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <T size={14} style={{ color: c.primaryText, fontFamily: fonts.bold }}>
                {`Show more (${n(g.rows.length - shown)} left)`}
              </T>
            </Pressable>
          )}
        </View>
      </Collapsible>
    </View>
  );
}

export function ImportReportView({ report: r, sample = false }: { report: ImportReport; sample?: boolean }) {
  const c = useTheme();
  const s = reportSummary(r);
  const [status, setStatus] = useState("");
  const run = async (f: () => Promise<void>, done: string) => {
    try {
      await f();
      setStatus(done);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <>
      <InfoSection title={r.fileName} icon={null}>
        {sample && (
          <T size={12} style={{ fontFamily: fonts.bold, color: c.primaryText }} testID="report-sample">
            Sample
          </T>
        )}
        <T size={14} testID="report-meta">
          {[
            r.kind === "counts" ? `Traffic counts${r.year ? ` (FY${r.year})` : ""}` : "Crash reports",
            r.sheet ? `sheet ${r.sheet}` : "",
            r.status === "preview" ? `Previewed ${when(r.importedAt)} · not imported yet` : `Imported ${when(r.importedAt)}`,
            r.importedBy ? `by ${r.importedBy}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </T>
        <T size={15} style={{ fontFamily: fonts.bold }} testID="report-summary">
          {summaryLine(s)}
        </T>
        {s.groups.map((g) => (
          <T key={g.title} muted size={13}>
            {`${g.title}: ${n(g.rows)}`}
          </T>
        ))}
        <T muted size={12}>
          {`“Row” is the row in your file (${rowColumn.toLowerCase()} in the download). Your file wasn’t changed: fix it there and import it again.`}
        </T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button
            outline
            icon={FileSpreadsheet}
            label="Download Excel"
            disabled={sample}
            onPress={() => run(() => downloadReportExcel(r), "Excel report downloaded.")}
          />
          <Button
            outline
            icon={Download}
            label="Download CSV"
            disabled={sample}
            onPress={() => run(() => downloadReportCsv(r), "CSV report downloaded.")}
          />
        </View>
        {!!status && (
          <T muted size={12} accessibilityLiveRegion="polite">
            {status}
          </T>
        )}
      </InfoSection>
      {!!r.cleaning?.kinds.length && (
        <InfoSection title="Cleaning choices" icon={null}>
          <View style={{ gap: 8 }} testID="report-cleaning">
            <T muted size={12}>
              What the import cleaned, and what was chosen: Accepted (the team’s rules) or Kept original.
            </T>
            {r.cleaning.kinds.map((k) => (
              <View key={k.kind} style={{ gap: 2 }}>
                <T size={14} style={{ fontFamily: fonts.bold }}>
                  {k.line}
                </T>
                <T size={13} style={k.keptRows.length ? { color: c.primaryText } : undefined}>
                  {recordChoiceText(k)}
                </T>
              </View>
            ))}
          </View>
        </InfoSection>
      )}
      {r.skipped.map((g) => (
        <FullSection key={g.key}>
          <Group g={g} startOpen testID={`report-group-${g.key}`} />
        </FullSection>
      ))}
      <FullSection>
        <Group g={r.used} startOpen={!r.skipped.length} testID="report-group-used" />
      </FullSection>
    </>
  );
}
