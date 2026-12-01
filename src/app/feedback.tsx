// "Send feedback to the City": anyone (guest or signed in) can report road
// damage, traffic or signal problems, a data issue in this app, or anything
// else, with an optional road, location or dropped pin, up to 3 photos and an
// optional name and email for a reply. Messages go to the City admins' inbox.
// Not for emergencies. Separate from the rankings: nothing here changes them.
import { router, useLocalSearchParams } from "expo-router";
import {
  Camera,
  CircleCheck,
  ImagePlus,
  LocateFixed,
  MapPin,
  Route,
  TriangleAlert,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import { InfoPage, InfoSection } from "../components/InfoPage";
import { PinPicker } from "../components/PinPicker";
import { RoadPicker } from "../components/RoadPicker";
import { TourSpot } from "../components/TourSpot";
import { Button, Chip, FullSection, Input, T } from "../components/ui";
import {
  checkDraft,
  draftOf,
  editFeedback,
  editTimeLeft,
  type FeedbackCategory,
  type FeedbackDraft,
  feedbackCategories,
  feedbackLimits,
  feedbackContactNote,
  feedbackNote,
  myReports,
  notSetUp,
  type SentReport,
  sendAllowed,
  sendFeedback,
  sentMessage,
} from "../services/feedback";
import {
  currentLocation,
  pickPhotos,
  type PreparedPhoto,
  preparePhoto,
} from "../services/feedbackPhotos";
import { useFlow } from "../store/useFlow";
import { useNow } from "../services/useNow";
import { EditCountdown } from "../components/EditCountdown";
import { PrivacyNote } from "../components/RecentAccounts";
import { fonts, useTheme } from "../theme";

type Where =
  | { kind: "none" }
  | { kind: "road"; segmentKey: string }
  | { kind: "here"; lat: number; lng: number }
  | { kind: "pin"; lat: number; lng: number };

const empty = {
  category: "road" as FeedbackCategory,
  subject: "",
  message: "",
  name: "",
  email: "",
};

export default function SendFeedback() {
  const c = useTheme();
  // `segment`: report about a road (from its page). `edit`: edit a report
  // this person sent, within 20 minutes.
  const params = useLocalSearchParams<{ segment?: string; edit?: string }>();
  const cloudAvailable = useFlow((s) => s.cloudAvailable);
  const user = useFlow((s) => s.cloudUser);
  const segments = useFlow((s) => s.results?.segments);
  const [form, setForm] = useState(empty);
  const [where, setWhere] = useState<Where>(
    params.segment
      ? { kind: "road", segmentKey: params.segment }
      : { kind: "none" },
  );
  const [picking, setPicking] = useState<"" | "road" | "pin">("");
  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [busy, setBusy] = useState<"" | "photos" | "location" | "send">("");
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  // The report just sent or being edited (null: a new report).
  const [report, setReport] = useState<SentReport | null>(null);
  // "sent": the confirmation; "edit": editing `report`; "": a new report.
  const [mode, setMode] = useState<"" | "sent" | "edit">("");
  // Photos already on the report being edited (paths in its folder).
  const [kept, setKept] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const now = useNow(1000);
  const timeLeft = report ? editTimeLeft(report.sentAt, now) : 0;
  const sentReports = useFlow((s) => s.sentReports);

  // Opening /feedback?edit=<id>: this device's copy, or the signed-in
  // sender's own report from the server.
  useEffect(() => {
    if (!params.edit) return;
    let live = true;
    const local = sentReports.find((r) => r.id === params.edit);
    const open = (r: SentReport) => {
      if (!live) return;
      setReport(r);
      startEditing(r);
    };
    if (local) open(local);
    else if (user)
      myReports(user.id)
        .then((rows) => {
          const f = rows.find((x) => x.id === params.edit);
          if (f)
            open({
              id: f.id,
              sentAt: Date.parse(f.created_at),
              userId: user.id,
              draft: draftOf(f),
              photoPaths: f.photo_paths,
            });
        })
        .catch(() => {});
    return () => {
      live = false;
    };
    // Only when the page opens for a report.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.edit]);
  const road = useMemo(
    () =>
      where.kind === "road"
        ? segments?.find((s) => s.id === where.segmentKey)
        : undefined,
    [where, segments],
  );

  const draft: FeedbackDraft = {
    ...form,
    segmentKey: where.kind === "road" ? where.segmentKey : undefined,
    lat: where.kind === "here" || where.kind === "pin" ? where.lat : undefined,
    lng: where.kind === "here" || where.kind === "pin" ? where.lng : undefined,
  };
  const errors = checkDraft(draft);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const addPhotos = async (camera: boolean) => {
    setError("");
    const room = feedbackLimits.photos - kept.length - photos.length;
    if (room <= 0) return;
    const files = await pickPhotos(camera, room);
    if (!files.length) return;
    setBusy("photos");
    try {
      const ready: PreparedPhoto[] = [];
      for (const f of files.slice(0, room)) ready.push(await preparePhoto(f));
      setPhotos((p) =>
        [...p, ...ready].slice(0, feedbackLimits.photos - kept.length),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const useMyLocation = async () => {
    setError("");
    setBusy("location");
    try {
      const here = await currentLocation();
      setWhere({ kind: "here", ...here });
      setPicking("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const send = async () => {
    setTried(true);
    setError("");
    if (Object.keys(errors).length) return;
    const allowed = sendAllowed(useFlow.getState().feedbackLog);
    if (!allowed.ok) return setError(allowed.message);
    setBusy("send");
    try {
      const sentReport = await sendFeedback(
        draft,
        photos.map((p) => p.blob),
        user?.id ?? null,
      );
      useFlow.setState((s) => ({
        feedbackLog: [...s.feedbackLog, Date.now()],
        sentReports: [sentReport, ...s.sentReports].slice(0, 20),
      }));
      setReport(sentReport);
      setSaved(false);
      setMode("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  function startEditing(r: SentReport) {
    const d = r.draft;
    setForm({
      category: d.category,
      subject: d.subject,
      message: d.message,
      name: d.name,
      email: d.email,
    });
    setWhere(
      d.segmentKey
        ? { kind: "road", segmentKey: d.segmentKey }
        : d.lat != null && d.lng != null
          ? { kind: "pin", lat: d.lat, lng: d.lng }
          : { kind: "none" },
    );
    setKept(r.photoPaths);
    setPhotos([]);
    setTried(false);
    setError("");
    setSaved(false);
    setMode("edit");
  }
  const saveEdit = async () => {
    if (!report) return;
    setTried(true);
    setError("");
    if (Object.keys(errors).length) return;
    setBusy("send");
    try {
      const photoPaths = await editFeedback(
        report,
        draft,
        kept,
        photos.map((p) => p.blob),
      );
      const updated = { ...report, draft, photoPaths };
      setReport(updated);
      useFlow.setState((s) => ({
        sentReports: s.sentReports.map((r) =>
          r.id === updated.id ? updated : r,
        ),
      }));
      setSaved(true);
      setMode("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const startOver = () => {
    setForm(empty);
    setWhere({ kind: "none" });
    setPhotos([]);
    setTried(false);
    setReport(null);
    setKept([]);
    setMode("");
    setError("");
  };

  if (mode === "sent" && report)
    return (
      <InfoPage title="Send feedback to the City">
        <FullSection style={{ gap: 14, alignItems: "flex-start" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <CircleCheck size={24} color={c.successText} />
            <T
              heading
              size={20}
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
            >
              {saved ? "Changes saved." : sentMessage}
            </T>
          </View>
          <T muted size={14} style={{ lineHeight: 20 }}>
            Thank you. City staff read the messages in this inbox.
          </T>
          <EditCountdown timeLeft={timeLeft} />
          <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
            {timeLeft > 0 && (
              <Button
                label="Edit report"
                onPress={() => startEditing(report)}
              />
            )}
            <Button label="Send another" outline onPress={startOver} />
            <Button
              label="Done"
              outline
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/menu")
              }
            />
          </View>
        </FullSection>
      </InfoPage>
    );

  return (
    <InfoPage
      title={mode === "edit" ? "Edit your report" : "Send feedback to the City"}
      intro={
        mode === "edit"
          ? "Change anything you sent. The City sees the latest version."
          : "Tell the City about a road problem, a traffic signal or something in this app’s data."
      }
    >
      {mode === "edit" && <EditCountdown timeLeft={timeLeft} />}
      <View
        accessibilityRole="alert"
        style={{
          flexDirection: "row",
          gap: 10,
          padding: 14,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: c.noticeBorder,
          backgroundColor: c.noticeFill,
        }}
      >
        <TriangleAlert size={18} color={c.onNotice} />
        <T size={14} style={{ flex: 1, lineHeight: 20, color: c.onNotice }}>
          {feedbackNote}
        </T>
      </View>
      {!cloudAvailable && (
        <T size={14} style={{ color: c.dangerText }}>
          {notSetUp}
        </T>
      )}

      <TourSpot id="feedback-form">
        <InfoSection title="Your message" icon={null}>
          <Label text="Category" />
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Category"
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
          >
            {feedbackCategories.map((cat) => (
              <Chip
                key={cat.id}
                label={cat.label}
                active={form.category === cat.id}
                onPress={() => set({ category: cat.id })}
              />
            ))}
          </View>
          <Label text="Subject (optional)" />
          <Input
            value={form.subject}
            onChangeText={(subject) => set({ subject })}
            placeholder="A few words, e.g. Pothole near the curb"
            accessibilityLabel="Subject"
            maxLength={feedbackLimits.subjectMax}
          />
          <FieldError text={tried ? errors.subject : undefined} />
          <Label text="Message" />
          <Input
            value={form.message}
            onChangeText={(message) => set({ message })}
            placeholder="What’s happening, and where?"
            accessibilityLabel="Message"
            multiline
            numberOfLines={6}
            maxLength={feedbackLimits.messageMax}
            textAlignVertical="top"
            style={{ borderRadius: 18, alignItems: "flex-start", minHeight: 140 }}
          />
          <T muted size={12} style={{ alignSelf: "flex-end" }}>
            {form.message.length.toLocaleString("en-US")} /{" "}
            {feedbackLimits.messageMax.toLocaleString("en-US")}
          </T>
          <FieldError text={tried ? errors.message : undefined} />
        </InfoSection>
      </TourSpot>

      <InfoSection title="Location (optional)" icon={null}>
        {where.kind !== "none" && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              padding: 12,
              borderRadius: 14,
              backgroundColor: c.dataSurface,
            }}
          >
            <MapPin size={18} color={c.ink} />
            <T size={14} style={{ flex: 1 }}>
              {where.kind === "road"
                ? road
                  ? roadLabel(road)
                  : where.segmentKey
                : `${where.kind === "here" ? "My location" : "Pin"}: ${where.lat.toFixed(5)}, ${where.lng.toFixed(5)}`}
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove the location"
              onPress={() => setWhere({ kind: "none" })}
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={18} color={c.ink} />
            </Pressable>
          </View>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button
            outline
            icon={Route}
            label="Choose a road"
            onPress={() => setPicking(picking === "road" ? "" : "road")}
          />
          <Button
            outline
            icon={LocateFixed}
            label={busy === "location" ? "Finding you…" : "Use my location"}
            disabled={busy === "location"}
            onPress={useMyLocation}
          />
          <Button
            outline
            icon={MapPin}
            label="Drop a pin"
            onPress={() => setPicking(picking === "pin" ? "" : "pin")}
          />
        </View>
        {picking === "road" && (
          <RoadPicker
            title="Pick the road"
            onPick={(id) => {
              setWhere({ kind: "road", segmentKey: id });
              setPicking("");
            }}
            onCancel={() => setPicking("")}
          />
        )}
        {picking === "pin" && (
          <PinPicker
            value={where.kind === "pin" ? where : undefined}
            onChange={(p) => setWhere({ kind: "pin", ...p })}
          />
        )}
      </InfoSection>

      <InfoSection
        title={`Photos (optional, up to ${feedbackLimits.photos})`}
        icon={null}
        note="Photos are resized and their location and camera details are removed before sending."
      >
        {kept.length + photos.length > 0 && (
          <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
            {kept.map((path, i) => (
              <KeptPhoto
                key={path}
                index={i}
                onRemove={() => setKept((all) => all.filter((x) => x !== path))}
              />
            ))}
            {photos.map((p, i) => (
              <View key={p.url} style={{ width: 96, height: 96 }}>
                <Image
                  source={{ uri: p.url }}
                  accessibilityLabel={`Photo ${kept.length + i + 1}`}
                  style={{ width: 96, height: 96, borderRadius: 12 }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove photo ${kept.length + i + 1}`}
                  onPress={() =>
                    setPhotos((all) => all.filter((x) => x.url !== p.url))
                  }
                  style={{
                    position: "absolute",
                    top: -8,
                    right: -8,
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: c.ink,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <X size={14} color={c.surface} />
                  </View>
                </Pressable>
              </View>
            ))}
          </View>
        )}
        {kept.length + photos.length < feedbackLimits.photos && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button
              outline
              icon={Camera}
              label="Take a photo"
              disabled={busy === "photos"}
              onPress={() => addPhotos(true)}
            />
            <Button
              outline
              icon={ImagePlus}
              label={busy === "photos" ? "Preparing…" : "Choose photos"}
              disabled={busy === "photos"}
              onPress={() => addPhotos(false)}
            />
          </View>
        )}
      </InfoSection>

      <InfoSection
        title="Your name and email (optional)"
        icon={null}
        note="Only if you’d like the City to be able to reply."
      >
        <Input
          value={form.name}
          onChangeText={(name) => set({ name })}
          placeholder="Name"
          accessibilityLabel="Name"
          autoComplete="name"
          maxLength={feedbackLimits.nameMax}
        />
        <FieldError text={tried ? errors.name : undefined} />
        <Input
          value={form.email}
          onChangeText={(email) => set({ email })}
          placeholder="Email"
          accessibilityLabel="Email"
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
          maxLength={feedbackLimits.emailMax}
        />
        <FieldError text={tried ? errors.email : undefined} />
        <PrivacyNote text={feedbackContactNote} />
      </InfoSection>

      {!!error && (
        <T
          size={14}
          accessibilityLiveRegion="polite"
          style={{ color: c.dangerText }}
        >
          {error}
        </T>
      )}
      {mode === "edit" ? (
        <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
          <Button
            label={busy === "send" ? "Saving…" : "Save changes"}
            disabled={busy !== "" || timeLeft <= 0}
            onPress={saveEdit}
          />
          <Button
            outline
            label="Cancel"
            onPress={() => {
              setError("");
              setMode("sent");
            }}
          />
        </View>
      ) : (
        <Button
          label={busy === "send" ? "Sending…" : "Send to the City"}
          disabled={busy !== "" || !cloudAvailable}
          onPress={send}
        />
      )}
    </InfoPage>
  );
}

function Label({ text }: { text: string }) {
  return (
    <T size={14} style={{ fontFamily: fonts.bold }}>
      {text}
    </T>
  );
}

function FieldError({ text }: { text?: string }) {
  const c = useTheme();
  return text ? (
    <T size={13} style={{ color: c.dangerText }}>
      {text}
    </T>
  ) : null;
}

/** A photo already on the report (only admins can view it): a tile to remove. */
function KeptPhoto({ index, onRemove }: { index: number; onRemove: () => void }) {
  const c = useTheme();
  return (
    <View
      style={{
        width: 96,
        height: 96,
        borderRadius: 12,
        backgroundColor: c.dataSurface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <ImagePlus size={20} color={c.muted} />
      <T muted size={12}>
        Photo {index + 1}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove photo ${index + 1}`}
        onPress={onRemove}
        style={{
          position: "absolute",
          top: -8,
          right: -8,
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: c.ink,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={14} color={c.surface} />
        </View>
      </Pressable>
    </View>
  );
}
