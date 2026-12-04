// Road changes: every segment whose road type was changed (construction or
// lane changes), with the effect on capacity, V/C and each ward's ranks.
// People's own changes are what-ifs on their device; City admins can make a
// change official for everyone, with the same warnings, reason and 10-minute
// wait as Finalize data. The app only shows the effect of a change; it never
// recommends construction or projects.
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import { wardRankChanges, withoutChanges } from "../analysis/roadChangeEffects";
import { changeTag, hasEnded, levelName, levelOf } from "../analysis/roadChanges";
import type { Results, RoadChange, SegmentResult } from "../analysis/types";
import { CapacityLevelPicker, ChangeTag, WhatIfBanners } from "../components/CapacityTools";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { InfoPage, InfoSection, Paragraph } from "../components/InfoPage";
import { TourSpot } from "../components/TourSpot";
import { Button, FullSection, Input, T } from "../components/ui";
import { finalizeWord } from "../components/OfficialAdmin";
import {
  historyLine,
  listOfficialRoadChanges,
  publishRoadChange,
  removeOfficialRoadChange,
  type OfficialRoadChangeRow,
} from "../services/officialRoadChanges";
import { reasonOk } from "../services/officialData";
import { openRoad } from "../services/roadLinks";
import { combine, useFlow, useIsAdmin } from "../store/useFlow";
import { fonts, useTheme } from "../theme";

const n = (v: number | undefined) => (v === undefined ? "N/A" : Math.round(v).toLocaleString("en-US"));
const vc2 = (v: number | undefined) => (v === undefined ? "N/A" : (Math.round(v * 100) / 100).toFixed(2));

export default function RoadChanges() {
  const c = useTheme();
  const admin = useIsAdmin();
  const results = useFlow((s) => s.results);
  const files = useFlow((s) => s.files);
  const settings = useFlow((s) => s.settings);
  const level = levelOf(settings);
  const before = useMemo(
    () => (results && files.length ? withoutChanges(combine(files), settings) : null),
    [results, files, settings],
  );
  const changed = (results?.segments ?? []).filter((s) => s.roadChange);
  const mine = changed.filter((s) => !s.roadChange!.official);
  const official = changed.filter((s) => s.roadChange!.official);
  const [history, setHistory] = useState<OfficialRoadChangeRow[] | null>(null);
  const [publish, setPublish] = useState<SegmentResult | null>(null);
  const [remove, setRemove] = useState<SegmentResult | null>(null);
  const [undoAll, setUndoAll] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!admin) return;
    listOfficialRoadChanges()
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [admin, settings.officialRoadChanges]);
  return (
    <InfoPage
      title="Road changes"
      intro="Change a road’s type for construction or lane changes and see the effect on capacity, V/C and every ranked list. Your changes are your own what-ifs; the official rankings don’t change."
    >
      <WhatIfBanners />
      <TourSpot id="road-changes-list">
        <FullSection style={{ gap: 12 }}>
          <CapacityLevelPicker />
        </FullSection>
      </TourSpot>
      {status ? (
        <T size={13} accessibilityLiveRegion="polite" style={{ color: c.primaryText }}>
          {status}
        </T>
      ) : null}
      <InfoSection title={`Your changes (${mine.length})`} icon={null}>
        {mine.length ? (
          <>
            {mine.map((s) => (
              <ChangeRow
                key={s.id}
                segment={s}
                before={before}
                after={results!}
                level={levelName(level)}
                onPublish={admin ? () => setPublish(s) : undefined}
              />
            ))}
            <Button outline danger label="Undo all my changes" onPress={() => setUndoAll(true)} />
          </>
        ) : (
          <Paragraph>
            No changes yet. Open a road (from Rankings, the map or a road page) and tap Change road type.
          </Paragraph>
        )}
      </InfoSection>
      <InfoSection title={`Official road changes (${official.length})`} icon={null}>
        {official.length ? (
          official.map((s) => (
            <ChangeRow
              key={s.id}
              segment={s}
              before={before}
              after={results!}
              level={levelName(level)}
              onRemove={admin ? () => setRemove(s) : undefined}
            />
          ))
        ) : (
          <Paragraph>No official road changes. Everyone sees the ACOG road types from the data.</Paragraph>
        )}
        {admin && history && history.length > 0 && (
          <View style={{ gap: 4 }} testID="road-change-history">
            <T size={13} style={{ fontFamily: fonts.bold }}>History</T>
            {history.map((h) => (
              <T key={h.id} muted size={12}>
                {h.segment_id}: {historyLine(h)}
              </T>
            ))}
          </View>
        )}
      </InfoSection>
      <ConfirmDialog
        visible={undoAll}
        title="Undo all your road changes?"
        body="Every ranked list goes back to the road types without your changes. Official road changes stay."
        onDismiss={() => setUndoAll(false)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setUndoAll(false) },
          {
            label: "Undo all",
            tone: "destructive",
            onPress: () => {
              useFlow.getState().undoRoadChange("all");
              setUndoAll(false);
              setStatus("Your road changes were undone.");
            },
          },
        ]}
      />
      {publish && (
        <OfficialSteps
          mode="publish"
          segment={publish}
          onCancel={() => setPublish(null)}
          onDone={(m) => {
            setPublish(null);
            setStatus(m);
          }}
        />
      )}
      {remove && (
        <OfficialSteps
          mode="remove"
          segment={remove}
          onCancel={() => setRemove(null)}
          onDone={(m) => {
            setRemove(null);
            setStatus(m);
          }}
        />
      )}
    </InfoPage>
  );
}

function ChangeRow({
  segment: s,
  before,
  after,
  level,
  onPublish,
  onRemove,
}: {
  segment: SegmentResult;
  before: Results | null;
  after: Results;
  level: string;
  onPublish?: () => void;
  onRemove?: () => void;
}) {
  const c = useTheme();
  const change = s.roadChange!;
  const old = before?.segments.find((x) => x.id === s.id);
  const ended = hasEnded(change);
  const personal = !change.official;
  return (
    <View
      testID={`road-change-${s.id}`}
      style={{ gap: 6, paddingVertical: 10, borderTopWidth: 1, borderColor: c.divider }}
    >
      <T size={14} style={{ fontFamily: fonts.bold }}>{roadLabel(s)}</T>
      <ChangeTag segment={s} compact />
      <T size={13}>
        {change.originalType} → {s.facility}
      </T>
      <T size={13}>
        Capacity ({level}): {n(change.originalCapacity)} → {n(s.capacity)} · V/C {vc2(old?.vc)} → {vc2(s.vc)}
      </T>
      {before &&
        wardRankChanges(before, after, s.id).map((line) => (
          <T key={line} muted size={12}>
            {line}
          </T>
        ))}
      {change.reason ? <T size={12}>Reason: {change.reason}</T> : null}
      {change.start || change.end ? (
        <T size={12}>
          Dates: {change.start || "?"} to {change.end || "?"}
        </T>
      ) : null}
      {change.official && change.publishReason ? (
        <T muted size={12}>
          Made official{change.publishedBy ? ` by ${change.publishedBy}` : ""}: {change.publishReason}
        </T>
      ) : null}
      {ended && personal && (
        <View
          testID="construction-ended"
          style={{ padding: 10, borderRadius: 12, backgroundColor: c.noticeFill ?? c.chipTint, gap: 6 }}
        >
          <T size={13} style={{ fontFamily: fonts.bold, color: c.onNotice ?? c.ink }}>
            Construction ended – change back?
          </T>
          <Button outline label="Change back" onPress={() => useFlow.getState().undoRoadChange(s.id)} />
        </View>
      )}
      {ended && !personal && (
        <T size={12} style={{ fontFamily: fonts.bold }}>Construction ended. A City admin can remove this official change.</T>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button outline label="Road page" onPress={() => openRoad(s.id)} />
        {personal && <Button outline label="Edit" onPress={() => useFlow.getState().set({ roadChangeFor: s.id })} />}
        {personal && <Button outline label="Undo" onPress={() => useFlow.getState().undoRoadChange(s.id)} />}
        <Button
          outline
          label="Before vs after"
          onPress={() => router.push({ pathname: "/compare", params: { a: s.id, b: s.id, mode: "change" } })}
        />
        {onPublish && <Button outline label="Make official…" onPress={onPublish} />}
        {onRemove && <Button outline danger label="Remove official change…" onPress={onRemove} />}
      </View>
    </View>
  );
}

const publishSteps = [
  {
    title: "This changes the rankings for everyone.",
    body: "Every visitor will see this road change on the rankings, map, road pages and Watch list, labeled “Official road change”, not just you.",
  },
  {
    title: "This updates everyone’s apps and websites.",
    body: "Phones, installed apps, the website and the /landing page will switch the next time they open, or within a few minutes if they’re already open.",
  },
] as const;

function OfficialSteps({
  mode,
  segment,
  onCancel,
  onDone,
}: {
  mode: "publish" | "remove";
  segment: SegmentResult;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const c = useTheme();
  const [step, setStep] = useState(1);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const change = segment.roadChange!;
  const label = roadLabel(segment);
  const go = async () => {
    try {
      if (mode === "publish") {
        const mine: RoadChange = {
          type: useFlow.getState().settings.roadChanges?.[segment.id]?.type ?? change.type,
          lanes: change.lanes,
          reason: change.reason,
          start: change.start,
          end: change.end,
        };
        await publishRoadChange(segment.id, mine, reason);
        onDone(`${label} is now an official road change for everyone.`);
      } else {
        await removeOfficialRoadChange(change.officialId!, reason);
        onDone(`The official road change on ${label} was removed for everyone.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const lastTitle =
    mode === "publish"
      ? `Make this road change official: ${changeTag({ ...change, official: false })}`
      : "Remove this official road change?";
  return (
    <>
      {[1, 2].map((i) => (
        <ConfirmDialog
          key={i}
          visible={step === i}
          title={mode === "remove" && i === 1 ? "This changes the rankings for everyone." : publishSteps[i - 1].title}
          body={
            mode === "remove" && i === 1
              ? "Everyone goes back to this road’s type from the data. The change stays in the history."
              : publishSteps[i - 1].body
          }
          onDismiss={onCancel}
          actions={[
            { label: "Cancel", tone: "cancel", onPress: onCancel },
            { label: "Continue", onPress: () => setStep(i + 1) },
          ]}
        />
      ))}
      <ConfirmDialog
        visible={step === 3}
        title={lastTitle}
        body={`${label}: ${change.originalType} → ${segment.facility}. Changes can be made no more often than every 10 minutes.`}
        onDismiss={onCancel}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: onCancel },
          {
            label: mode === "publish" ? "Make official" : "Remove for everyone",
            tone: "destructive",
            disabled: typed.trim() !== finalizeWord || !reasonOk(reason),
            onPress: () => void go(),
          },
        ]}
      >
        <View style={{ gap: 8 }} testID="road-change-official-step">
          <Input
            value={reason}
            onChangeText={setReason}
            placeholder="Reason (shown in the history)"
            accessibilityLabel="Reason (3 to 200 characters)"
            testID="road-official-reason"
          />
          <Input
            value={typed}
            onChangeText={setTyped}
            placeholder={`Type ${finalizeWord}`}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel={`Type ${finalizeWord} to confirm`}
            testID="road-official-word"
          />
          {error ? (
            <T size={12} style={{ color: c.dangerText }}>
              {error}
            </T>
          ) : null}
        </View>
      </ConfirmDialog>
    </>
  );
}
