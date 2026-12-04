// The presentation and detailed tours' admin-tool steps, as read-only samples: Update
// data (Add new data, Fix file format), an import preview, Restore official
// rankings, the Inbox, a report, the watch line and Finalize data. Everyone
// sees the Inbox, report and import preview samples (a real inbox would show
// real people's names and emails; a real preview needs a real import);
// non-admins also see the samples of the rest. Made-up data only, nothing
// loaded from or sent to the server, every button disabled, nothing saved.
// Only while the Presentation or Detailed tour is running; otherwise (opened by URL,
// after the tour ends or is paused) it goes back to the Menu.
import { change, type CleanChange, type CleanKind } from "../analysis/cleaning";
import { CleaningChoices } from "../components/CleaningChoices";
import { importNothingChanges } from "../services/cleaningReport";
import { router, useLocalSearchParams, usePathname } from "expo-router";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FolderOpen,
  GitCompare,
  History,
  Save,
  Settings2,
  SquareTerminal,
  Check,
  FileCog,
  RotateCcw,
  Upload,
  CheckSquare,
  CloudUpload,
  FileDown,
  ImageIcon,
  Mail,
  MapPin,
  Minus,
  Plus,
  Share2,
  Sheet,
} from "lucide-react-native";
import { useEffect } from "react";
import { View } from "react-native";
import { InfoPage, InfoSection } from "../components/InfoPage";
import { ContactCheckbox } from "../components/ReportShare";
import { ImportReportView } from "../components/ImportReportView";
import { TourSpot } from "../components/TourSpot";
import { sampleImportReport } from "../config/sampleImportReport";
import { Button, T } from "../components/ui";
import { defaultWatchLine, formatWatchLine } from "../config/watchLine";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";

export type DemoView =
  | "update"
  | "preview"
  | "restore"
  | "inbox"
  | "report"
  | "watch"
  | "finalize"
  | "fixformat"
  | "manage"
  | "tools"
  | "importreport";

/** What the sample import cleaned (made-up rows and numbers). */
const sampleChange = (kind: CleanKind, count: number, from: number, record: (i: number) => string, original: string) =>
  Array.from({ length: count }, (_, i) => change(kind, from + i * 7, record(i), original));
export const sampleCleaningChanges: CleanChange[] = [
  ...sampleChange("duplicateCrash", 18, 40, (i) => `Accident #S-${1000 + i}`, "Sample crash record"),
  ...sampleChange("parkingLot", 212, 60, (i) => `Accident #S-${2000 + i}`, "Sample parking lot"),
  ...sampleChange("crashStreetName", 3, 90, (i) => `Accident #S-${3000 + i}`, "W Sample St"),
  ...sampleChange("outsideNorman", 35, 120, (i) => `Accident #S-${4000 + i}`, "Sample location"),
  ...sampleChange("blankCount", 2, 14, (i) => `Loc ID S${i + 1}`, ""),
  ...sampleChange("countNotMatched", 3, 22, (i) => `Loc ID S${i + 10}`, "Sample Rd"),
];

/** Made-up reports, clearly labeled. No real names, emails or places of anyone. */
export const sampleReports = [
  {
    id: "sample-1",
    category: "Road damage / pothole",
    subject: "Pothole in the right lane",
    message:
      "There's a deep pothole in the right lane just past the light. Cars swerve around it at rush hour.",
    from: "Sample resident A",
    place: "Lindsey St near Berry Rd (sample location)",
    when: "Sample · 2 days ago",
    photos: 2,
    unread: true,
  },
  {
    id: "sample-2",
    category: "Traffic or signals",
    subject: "Left-turn signal is very short",
    message:
      "Only two or three cars get through the left-turn arrow in the evening.",
    from: "Sample resident B",
    place: "Classen Blvd (sample location)",
    when: "Sample · 4 days ago",
    photos: 0,
    unread: true,
  },
  {
    id: "sample-3",
    category: "Data in this app",
    subject: "Question about a traffic count",
    message: "Is the count on this road from this year or an earlier one?",
    from: "Sample resident C",
    place: "No location given",
    when: "Sample · 1 week ago",
    photos: 0,
    unread: false,
  },
] as const;

const titles: Record<DemoView, string> = {
  update: "Update data (sample)",
  preview: "Review your update (sample)",
  restore: "Update data (sample)",
  inbox: "Inbox (sample)",
  report: "Report (sample)",
  watch: "Admin settings (sample)",
  finalize: "Finalize data (sample)",
  fixformat: "Fix file format (sample)",
  manage: "Update data (sample)",
  tools: "Admin tools (sample)",
  importreport: "Import report (sample)",
};

export default function TourAdminDemo() {
  // Only while the Presentation tour runs (Pause clears it, so a paused tour
  // goes back to the Menu too).
  const allowed = useFlow(
    (s) => s.tour?.mode === "presentation" || s.tour?.mode === "detailed",
  );
  const { view = "inbox" } = useLocalSearchParams<{ view?: DemoView }>();
  const v: DemoView = view in titles ? view : "inbox";
  // Only when this page is the one showing: a copy left in the history under
  // the tour's later pages must not pull the app to the Menu when the tour ends.
  const showing = usePathname() === "/tour-admin";
  useEffect(() => {
    if (allowed || !showing) return;
    const t = setTimeout(() => router.replace("/menu"), 0);
    return () => clearTimeout(t);
  }, [allowed, showing]);
  if (!allowed) return null;
  return (
    <InfoPage
      title={titles[v]}
      intro="Sample screen: made-up data, nothing can be changed."
    >
      <SampleTag />
      {v === "update" && <UpdateDemo />}
      {v === "preview" && <PreviewDemo />}
      {v === "restore" && <RestoreDemo />}
      {v === "inbox" && <InboxDemo />}
      {v === "report" && <ReportDemo />}
      {v === "watch" && <WatchDemo />}
      {v === "finalize" && <FinalizeDemo />}
      {v === "fixformat" && <FixFormatDemo />}
      {v === "manage" && <ManageDemo />}
      {v === "tools" && <ToolsDemo />}
      {v === "importreport" && <ImportReportDemo />}
    </InfoPage>
  );
}

function SampleTag() {
  const c = useTheme();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: c.tileTint,
      }}
    >
      <T size={11} style={{ color: c.onTileTint, fontFamily: fonts.bold }}>
        Sample
      </T>
    </View>
  );
}

/** The "pass it along" buttons, all disabled (nothing is shared in a tour). */
function SampleShare({ compact = false }: { compact?: boolean }) {
  return (
    <View style={{ gap: compact ? 6 : 10 }} testID="demo-share">
      <ContactCheckbox checked={false} onChange={() => {}} hideNote={compact} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button outline icon={Mail} label="Email" disabled onPress={() => {}} />
        <Button
          outline
          icon={Share2}
          label="Share"
          disabled
          onPress={() => {}}
        />
        <Button
          outline
          icon={FileDown}
          label="Download PDF"
          disabled
          onPress={() => {}}
        />
        <Button
          outline
          icon={Sheet}
          label="Export CSV"
          disabled
          onPress={() => {}}
        />
      </View>
    </View>
  );
}

function InboxDemo() {
  const c = useTheme();
  return (
    <InfoSection title="Messages" icon={Mail}>
      <View style={{ gap: 0 }}>
        <View style={{ gap: 10, paddingBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <T size={15} style={{ flex: 1, fontFamily: fonts.bold }}>
              Pass reports along
            </T>
            <Button
              outline
              icon={CheckSquare}
              label="Select"
              disabled
              onPress={() => {}}
            />
          </View>
          <SampleShare />
        </View>
        {/* The tour points at the messages (not the share buttons above). */}
        <TourSpot id="demo-inbox-list" style={{ gap: 0 }}>
          {sampleReports.map((r, i) => (
            <View
              key={r.id}
              testID={`demo-report-row-${r.id}`}
              style={{
                flexDirection: "row",
                gap: 12,
                paddingVertical: 12,
                borderTopWidth: i ? 1 : 0,
                borderColor: c.divider,
              }}
            >
              {/* Select mode: a checkbox on each message (the first one ticked). */}
              <View
                accessibilityRole="checkbox"
                accessibilityState={{ checked: i === 0, disabled: true }}
                accessibilityLabel={`Select: ${r.subject}`}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  borderWidth: 2,
                  marginTop: 2,
                  borderColor: i === 0 ? c.primary : c.muted,
                  backgroundColor: i === 0 ? c.primary : c.surface,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: 0.6,
                }}
              >
                {i === 0 && (
                  <Check size={16} color={c.onPrimary} strokeWidth={3} />
                )}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View
                  style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
                >
                  <SampleTag />
                  <T muted size={12}>
                    {`${r.category} · ${r.when.replace("Sample · ", "")}`}
                  </T>
                </View>
                <T
                  size={15}
                  style={{ fontFamily: r.unread ? fonts.bold : fonts.body }}
                >
                  {r.subject}
                </T>
                <T muted size={13} numberOfLines={1}>
                  {r.message}
                </T>
              </View>
              {r.photos > 0 && <PhotoBox size={56} />}
            </View>
          ))}
        </TourSpot>
      </View>
    </InfoSection>
  );
}

function PhotoBox({ size }: { size: number }) {
  const c = useTheme();
  return (
    <View
      accessibilityLabel="Sample photo"
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.dataSurface,
        borderWidth: 1,
        borderColor: c.divider,
      }}
    >
      <ImageIcon size={Math.round(size / 3)} color={c.muted} />
    </View>
  );
}

function ReportDemo() {
  const c = useTheme();
  const r = sampleReports[0];
  return (
    <InfoSection title={r.subject} icon={null}>
      <TourSpot id="demo-report" style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <SampleTag />
          <T muted size={12}>
            {`${r.category} · ${r.when}`}
          </T>
        </View>
        <T size={13} muted>{`From ${r.from}`}</T>
        <T size={15} style={{ lineHeight: 22 }}>
          {r.message}
        </T>
        {/* Location and photos side by side, so the whole report (and its
            share buttons) fits next to the tour card. */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              padding: 10,
              borderRadius: 14,
              backgroundColor: c.dataSurface,
            }}
          >
            <MapPin size={18} color={c.primaryText} />
            <T size={13} style={{ flex: 1 }}>
              {r.place}
            </T>
          </View>
          {Array.from({ length: r.photos }, (_, i) => (
            <PhotoBox key={i} size={56} />
          ))}
        </View>
        <SampleShare compact />
      </TourSpot>
    </InfoSection>
  );
}

function WatchDemo() {
  const c = useTheme();
  return (
    <InfoSection title="Admin" icon={null}>
      <TourSpot id="demo-watch-line" style={{ gap: 10 }}>
        <T size={15} style={{ fontFamily: fonts.bold }}>
          Watch line (V/C)
        </T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Button
            outline
            icon={Minus}
            label="Lower"
            disabled
            onPress={() => {}}
          />
          <View
            style={{
              minWidth: 72,
              minHeight: 44,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: c.border,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <T size={16} style={{ fontFamily: fonts.bold }}>
              {formatWatchLine(defaultWatchLine)}
            </T>
          </View>
          <Button
            outline
            icon={Plus}
            label="Raise"
            disabled
            onPress={() => {}}
          />
        </View>
        <T muted size={13}>
          Roads at or above this V/C show on the Watch list. Over capacity stays
          at 1.0. It only changes the admin’s own view.
        </T>
      </TourSpot>
    </InfoSection>
  );
}

function FinalizeDemo() {
  return (
    <InfoSection title="Admin" icon={null}>
      <TourSpot id="demo-finalize" style={{ gap: 10 }}>
        <T size={15} style={{ fontFamily: fonts.bold }}>
          Finalize data
        </T>
        <T muted size={13}>
          Publish uploaded data as the official rankings for everyone.
        </T>
        <Button
          icon={CloudUpload}
          label="Finalize data"
          disabled
          onPress={() => {}}
        />
      </TourSpot>
    </InfoSection>
  );
}

function UpdateDemo() {
  return (
    <InfoSection title="Update" icon={null}>
      <TourSpot id="demo-update" style={{ gap: 10 }}>
        <T size={15} style={{ fontFamily: fonts.bold }}>
          Add new data & re-rank
        </T>
        <T muted size={13}>
          Choose a new year of traffic counts or a police crash export. Every
          ward is re-ranked.
        </T>
        <Button
          icon={Upload}
          label="Add new data & re-rank"
          disabled
          onPress={() => {}}
        />
      </TourSpot>
      <TourSpot id="demo-fixformat-row" style={{ gap: 10, paddingTop: 6 }}>
        <T size={15} style={{ fontFamily: fonts.bold }}>
          Fix file format
        </T>
        <T muted size={13}>
          Rearranges a file’s columns into the accepted layout without changing
          its data.
        </T>
        <Button
          outline
          icon={FileCog}
          label="Fix file format"
          disabled
          onPress={() => {}}
        />
      </TourSpot>
    </InfoSection>
  );
}

/** A made-up import report (the tours' sample, read-only). */
function ImportReportDemo() {
  return (
    <TourSpot id="demo-import-report">
      <ImportReportView report={sampleImportReport} sample />
    </TourSpot>
  );
}

/** What an import shows before anything changes (made-up numbers). */
function PreviewDemo() {
  const c = useTheme();
  return (
    <InfoSection title="Review your update" icon={null}>
      <TourSpot id="demo-import-preview" style={{ gap: 10 }}>
        <View
          style={{
            gap: 6,
            padding: 14,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface,
          }}
        >
          <T size={15} style={{ fontFamily: fonts.bold }}>
            Sample FY2027 traffic counts: 100 rows
          </T>
          <T size={13}>97 matched to segments, 3 not matched</T>
          <T size={13}>Sample crash file: 2,300 new crashes</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ArrowRight size={16} color={c.ink} />
            <T size={13} style={{ fontFamily: fonts.bold }}>
              12 segments change rank in 5 wards
            </T>
          </View>
        </View>
        <T muted size={13}>
          {importNothingChanges}
        </T>
        {/* The real preview's cleaning card, in its Summary view, read-only. */}
        <TourSpot id="demo-cleaning">
          <CleaningChoices
            fileName="Sample file"
            changes={sampleCleaningChanges}
            readOnly
            testID="demo-cleaning"
          />
        </TourSpot>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button label="Import" disabled onPress={() => {}} />
          <Button outline label="Cancel" disabled onPress={() => {}} />
          <Button outline label="See full report" disabled onPress={() => {}} />
        </View>
      </TourSpot>
    </InfoSection>
  );
}

function RestoreDemo() {
  return (
    <InfoSection title="Start over" icon={null}>
      <TourSpot id="demo-restore" style={{ gap: 10 }}>
        <Button
          outline
          danger
          icon={RotateCcw}
          label="Restore official rankings (FY26)"
          disabled
          onPress={() => {}}
        />
        <T muted size={13}>
          Goes back to the latest official rankings. It asks first and offers to
          save your current rankings.
        </T>
      </TourSpot>
    </InfoSection>
  );
}

/** A disabled sample row: icon, title and one muted line. */
function SampleRow({
  icon: Icon,
  title,
  line,
}: {
  icon: typeof Upload;
  title: string;
  line: string;
}) {
  const c = useTheme();
  return (
    <View
      accessibilityState={{ disabled: true }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        opacity: 0.75,
      }}
    >
      <Icon size={20} color={c.ink} />
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} style={{ fontFamily: fonts.bold }}>
          {title}
        </T>
        <T muted size={12}>
          {line}
        </T>
      </View>
    </View>
  );
}

/** Fix file format: a made-up column mapping and its check. */
function FixFormatDemo() {
  const c = useTheme();
  const rows = [
    ["street_nm", "ON"],
    ["lat_dd", "Latitude"],
    ["lon_dd", "Longitude"],
    ["count_vpd", "NEW COUNT"],
  ];
  return (
    <InfoSection title="Your columns" icon={null}>
      <TourSpot id="demo-fix-format" style={{ gap: 8 }}>
        <T muted size={13}>
          sample_counts.csv · traffic counts
        </T>
        {rows.map(([from, to]) => (
          <View
            key={from}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <T size={14} style={{ flex: 1 }}>
              {from}
            </T>
            <ArrowRight size={16} color={c.muted} />
            <T size={14} style={{ flex: 1, fontFamily: fonts.bold }}>
              {to}
            </T>
          </View>
        ))}
        <T size={13} style={{ color: c.successText }}>
          Checked: sample rows, 0 values changed.
        </T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button
            icon={Download}
            label="Download fixed file"
            disabled
            onPress={() => {}}
          />
          <Button
            outline
            label="Use this file to re-rank"
            disabled
            onPress={() => {}}
          />
        </View>
      </TourSpot>
    </InfoSection>
  );
}

/** Data files, What changed, Analysis settings, Compare versions; Saved versions. */
function ManageDemo() {
  return (
    <>
      <InfoSection title="Update" icon={null}>
        <TourSpot id="demo-manage" style={{ gap: 4 }}>
          <SampleRow
            icon={FolderOpen}
            title="Data files"
            line="The files in this analysis"
          />
          <SampleRow
            icon={History}
            title="What changed last update"
            line="Roads that moved in each top 10"
          />
          <SampleRow
            icon={Settings2}
            title="Analysis settings"
            line="Match distance, lanes and capacities"
          />
          <SampleRow
            icon={GitCompare}
            title="Compare versions"
            line="Switch between data versions"
          />
        </TourSpot>
      </InfoSection>
      <InfoSection title="Saved versions" icon={null}>
        <TourSpot id="demo-saved" style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button
              icon={Save}
              label="Save current rankings"
              disabled
              onPress={() => {}}
            />
            <Button
              outline
              icon={FolderOpen}
              label="Open a saved file"
              disabled
              onPress={() => {}}
            />
          </View>
          <SampleRow
            icon={Save}
            title="Sample version"
            line="Saved · Load, Rename, Download, Delete"
          />
        </TourSpot>
      </InfoSection>
    </>
  );
}

/** The Excel tool, Colab, Downloads; Analysis review and the Timeline. */
function ToolsDemo() {
  return (
    <>
      <InfoSection title="Tools" icon={null}>
        <TourSpot id="demo-tools" style={{ gap: 4 }}>
          <SampleRow
            icon={FileSpreadsheet}
            title="Excel tool"
            line="Rerun the rankings in Excel"
          />
          <SampleRow
            icon={SquareTerminal}
            title="Google Colab"
            line="Rerun the analysis in a notebook"
          />
          <SampleRow
            icon={Download}
            title="Downloads"
            line="The raw data files"
          />
        </TourSpot>
      </InfoSection>
      <InfoSection title="Checks" icon={null}>
        <TourSpot id="demo-review" style={{ gap: 4 }}>
          <SampleRow
            icon={ClipboardCheck}
            title="Analysis review"
            line="Matched and unmatched records, lane checks"
          />
          <SampleRow
            icon={BookOpen}
            title="Timeline & lessons learned"
            line="How the project went"
          />
        </TourSpot>
      </InfoSection>
    </>
  );
}
