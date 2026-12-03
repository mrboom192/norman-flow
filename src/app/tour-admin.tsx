// The presentation tour's "City admin tools" steps: a read-only sample of
// the Inbox, a report, the watch line and Finalize data. It's used for every
// presenter for the Inbox and the report (a real inbox would show real
// people's names and emails), and for non-admins for the watch line and
// Finalize data. Made-up sample reports only, nothing loaded from the
// server, every button disabled. Outside a tour it goes back to the Menu.
import { router, useLocalSearchParams } from "expo-router";
import {
  Check,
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
import { TourSpot } from "../components/TourSpot";
import { Button, T } from "../components/ui";
import { defaultWatchLine, formatWatchLine } from "../config/watchLine";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";

export type DemoView = "inbox" | "report" | "watch" | "finalize";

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
  inbox: "Inbox (sample)",
  report: "Report (sample)",
  watch: "Admin settings (sample)",
  finalize: "Finalize data (sample)",
};

/** Sample screens only admins may see (the inbox and a report). */
export const adminViews: DemoView[] = ["inbox", "report"];

export default function TourAdminDemo() {
  const touring = useFlow((s) => !!s.tour);
  const admin = useFlow((s) => s.cloudUser?.role === "admin");
  const { view = "inbox" } = useLocalSearchParams<{ view?: DemoView }>();
  const v: DemoView = view in titles ? view : "inbox";
  // The sample inbox and report are for admins only; everyone else goes to
  // the Menu. All samples only during a tour; afterwards back to the Menu.
  const allowed = touring && (admin || !adminViews.includes(v));
  useEffect(() => {
    if (allowed) return;
    const t = setTimeout(() => router.replace("/menu"), 0);
    return () => clearTimeout(t);
  }, [allowed]);
  if (!allowed) return null;
  return (
    <InfoPage
      title={titles[v]}
      intro="Sample screen: made-up reports, nothing can be changed."
    >
      {v === "inbox" && <InboxDemo />}
      {v === "report" && <ReportDemo />}
      {v === "watch" && <WatchDemo />}
      {v === "finalize" && <FinalizeDemo />}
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
