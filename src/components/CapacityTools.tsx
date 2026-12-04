// What-if tools for City staff: the Combined weighting, the capacity level
// (LOS E official / LOS C) and road type changes for construction. Each one is
// a personal what-if; the official rankings stay V/C 50% · Collisions 50% at
// LOS E unless an admin makes a road change official. The app only shows the
// effect of a change and never recommends construction or projects.
import { router } from "expo-router";
import {
  ChevronDown,
  Construction,
  FlaskConical,
  Gauge,
  Minus,
  PencilRuler,
  Plus,
  Scale,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import { cleanWeight, isOfficialWeight, weightLabel } from "../analysis/rankings";
import {
  capacityLevelNote,
  capacityLevels,
  changeFor,
  changeTag,
  checkChange,
  levelName,
  levelOf,
  losCBanner,
  noLosCNote,
  oneWayKey,
  oneWayLanes,
  roadTypes,
  segmentTypeKey,
  typeCapacity,
  typeLabel,
} from "../analysis/roadChanges";
import type { CapacityLevel, RoadChange, SegmentResult } from "../analysis/types";
import { weightBanner, weightPresets, weightStep } from "../analysis/weighting";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { BannerLine } from "./DatasetBanner";
import { RangeSlider } from "./RangeSlider";
import { Sheet } from "./Sheet";
import { Button, Input, nativeLabel, T } from "./ui";

const num = (n: number | undefined) => (n === undefined ? "N/A" : Math.round(n).toLocaleString("en-US"));
const vc2 = (v: number | undefined) => (v === undefined ? "N/A" : (Math.round(v * 100) / 100).toFixed(2));

/** What-if settings held outside the app's store (the /landing page). */
export type WhatIfControl = {
  level: CapacityLevel;
  weight: number;
  setLevel: (level: CapacityLevel) => void;
  setWeight: (weight: number) => void;
};

/**
 * The what-if lines: LOS C in use, and a custom Combined weighting (only
 * where Combined rankings show), each with a one-tap way back.
 */
export function WhatIfBanners({
  combined = true,
  style,
  control,
}: {
  combined?: boolean;
  style?: ViewStyle;
  /** The landing page's own settings (it doesn't use the app's store). */
  control?: WhatIfControl;
}) {
  const storeLevel = useFlow((s) => levelOf(s.settings));
  const storeWeight = useFlow((s) => cleanWeight(s.settings.combinedWeight ?? 50));
  const storeSetLevel = useFlow((s) => s.setCapacityLevel);
  const storeSetWeight = useFlow((s) => s.setCombinedWeight);
  const level = control?.level ?? storeLevel;
  const weight = control?.weight ?? storeWeight;
  const setLevel = control?.setLevel ?? storeSetLevel;
  const setWeight = control?.setWeight ?? storeSetWeight;
  const showWeight = combined && !isOfficialWeight(weight);
  if (level === "e" && !showWeight) return null;
  return (
    <View style={[{ gap: 6 }, style]} testID="what-if-banners">
      {level === "c" && (
        <BannerLine
          icon={Gauge}
          text={losCBanner}
          action="Back to LOS E"
          onAction={() => setLevel("e")}
          tone="warn"
        />
      )}
      {showWeight && (
        <BannerLine
          icon={Scale}
          text={weightBanner(weight)}
          action="Back to official 50/50"
          onAction={() => setWeight(50)}
          tone="warn"
        />
      )}
    </View>
  );
}

/**
 * "Combined weighting": a 0–100% V/C slider in 5% steps, − / + buttons, a
 * number field for exact values and three quick buttons. The lists follow
 * live; the store is updated a moment after the slider stops moving.
 */
export function CombinedWeighting({ style, control }: { style?: ViewStyle; control?: WhatIfControl }) {
  const c = useTheme();
  const storeWeight = useFlow((s) => cleanWeight(s.settings.combinedWeight ?? 50));
  const storeSet = useFlow((s) => s.setCombinedWeight);
  const saved = control ? cleanWeight(control.weight) : storeWeight;
  const setWeight = control?.setWeight ?? storeSet;
  // While the slider moves the shown value runs ahead of the store; otherwise
  // it follows the store (a banner's Back button, a loaded version).
  const [draft, setDraft] = useState<number | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [error, setError] = useState("");
  const w = draft ?? saved;
  const text = typing ?? String(w);
  const setText = (t: string) => setTyping(t);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const apply = (value: number, now = false) => {
    const v = cleanWeight(value);
    setTyping(null);
    setError("");
    clearTimeout(timer.current);
    if (now) {
      setDraft(null);
      setWeight(v);
      return;
    }
    setDraft(v);
    timer.current = setTimeout(() => {
      setWeight(v);
      setDraft(null);
    }, 60);
  };
  const submit = () => {
    const t = text.trim().replace(/%$/, "");
    const n = Number(t);
    if (!t || !Number.isFinite(n) || n < 0 || n > 100) {
      setError("Enter a whole number from 0 to 100.");
      setTyping(null);
      return;
    }
    apply(Math.round(n), true);
  };
  const label = weightLabel(w);
  return (
    <View testID="combined-weighting" style={[{ gap: 10 }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Scale size={18} color={c.ink} />
        <T size={14} style={{ fontFamily: fonts.bold, flex: 1 }}>
          Combined weighting
        </T>
        <T size={13} testID="weighting-label" style={{ fontFamily: fonts.bold, color: c.primaryText }}>
          {label}
        </T>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <WeightStep icon={Minus} label="Less V/C weight" onPress={() => apply(w - weightStep, true)} disabled={w <= 0} />
        <View style={{ flex: 1 }}>
          <WeightSlider value={w} onChange={(v) => apply(v)} valueText={label} />
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T muted size={11}>All collisions</T>
            <T muted size={11}>All V/C</T>
          </View>
        </View>
        <WeightStep icon={Plus} label="More V/C weight" onPress={() => apply(w + weightStep, true)} disabled={w >= 100} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <T size={13} style={{ fontFamily: fonts.medium }}>V/C weight</T>
        <Input
          testID="weighting-input"
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          onBlur={submit}
          keyboardType="number-pad"
          inputMode="numeric"
          accessibilityLabel="V/C weight in percent, 0 to 100"
          style={{ width: 96, minHeight: 44 }}
        />
        <T muted size={13}>% · Collisions {100 - w}%</T>
      </View>
      {error ? (
        <T size={12} style={{ color: c.dangerText }} accessibilityLiveRegion="polite">
          {error}
        </T>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {weightPresets.map((p) => (
          <Pressable
            key={p.weight}
            accessibilityRole="button"
            accessibilityState={{ selected: w === p.weight }}
            {...({ "aria-pressed": w === p.weight } as object)}
            testID={`weighting-preset-${p.weight}`}
            onPress={() => apply(p.weight, true)}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 12,
              justifyContent: "center",
              borderRadius: 999,
              borderWidth: 1,
              borderColor: w === p.weight ? c.primaryOutline : c.inputBorder,
              backgroundColor: w === p.weight ? c.primary : c.surface,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <T size={13} style={{ fontFamily: fonts.bold, color: w === p.weight ? c.onPrimary : c.ink }}>
              {p.label}
            </T>
          </Pressable>
        ))}
      </View>
      <T muted size={12}>
        Each road’s V/C rank and collision rank are weighted by these shares, then doubled so 50/50 gives
        the usual V/C rank + collision rank. Lowest score ranks first. Only the Combined lists change.
      </T>
    </View>
  );
}

function WeightStep({
  icon: Icon,
  label,
  onPress,
  disabled,
}: {
  icon: typeof Plus;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: c.inputBorder,
        backgroundColor: c.surface,
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Icon size={18} color={c.ink} />
    </Pressable>
  );
}

function WeightSlider({
  value,
  onChange,
  valueText,
}: {
  value: number;
  onChange: (v: number) => void;
  valueText: string;
}) {
  return (
    <RangeSlider
      label="Combined weighting"
      value={value}
      min={0}
      max={100}
      step={weightStep}
      onChange={onChange}
      valueText={valueText}
    />
  );
}

/** "Capacity level": LOS E (official) or LOS C, with one plain sentence. */
export function CapacityLevelPicker({ style, control }: { style?: ViewStyle; control?: WhatIfControl }) {
  const c = useTheme();
  const storeLevel = useFlow((s) => levelOf(s.settings));
  const storeSet = useFlow((s) => s.setCapacityLevel);
  const level = control?.level ?? storeLevel;
  const setLevel = control?.setLevel ?? storeSet;
  const [open, setOpen] = useState(false);
  const current = capacityLevels.find((l) => l.id === level)!;
  return (
    <View style={[{ gap: 8 }, style]} testID="capacity-level">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nativeLabel(`Capacity level: ${current.label}`)}
        accessibilityHint="Opens the choices"
        testID="capacity-level-button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Gauge size={18} color={c.ink} />
        <T size={14} style={{ fontFamily: fonts.bold, flex: 1 }}>
          Capacity level
        </T>
        <View
          style={{
            minHeight: 40,
            paddingHorizontal: 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: c.inputBorder,
            backgroundColor: c.surface,
          }}
        >
          <T size={13} style={{ fontFamily: fonts.medium }}>{current.label}</T>
          <ChevronDown size={16} color={c.muted} />
        </View>
      </Pressable>
      <T muted size={12}>{capacityLevelNote}</T>
      {level === "c" && <T muted size={12}>{noLosCNote}</T>}
      <Sheet title="Capacity level" visible={open} onClose={() => setOpen(false)}>
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {capacityLevels.map((l) => (
            <Pressable
              key={l.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: l.id === level }}
              {...({ "aria-checked": l.id === level } as object)}
              testID={`capacity-level-${l.id}`}
              onPress={() => {
                setLevel(l.id);
                setOpen(false);
              }}
              style={({ pressed }) => ({
                minHeight: 56,
                justifyContent: "center",
                paddingHorizontal: 14,
                borderRadius: 14,
                borderWidth: l.id === level ? 2 : 1,
                borderColor: l.id === level ? c.primaryOutline : c.inputBorder,
                backgroundColor: c.surface,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <T size={14} style={{ fontFamily: fonts.bold }}>{l.label}</T>
            </Pressable>
          ))}
        </View>
        <T muted size={12}>{capacityLevelNote}</T>
      </Sheet>
    </View>
  );
}

/** "Changed", "Construction" (cone) or "Official road change", with the original type. */
export function ChangeTag({ segment, compact = false }: { segment: Pick<SegmentResult, "roadChange">; compact?: boolean }) {
  const c = useTheme();
  const change = segment.roadChange;
  if (!change) return null;
  const tag = changeTag(change);
  const Icon = tag === "Changed" ? PencilRuler : Construction;
  return (
    <View
      testID="change-tag"
      accessibilityLabel={`${tag}. Original type: ${change.originalType ?? "unknown"}.`}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          paddingHorizontal: 8,
          minHeight: 22,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: c.noticeBorder ?? c.border,
          backgroundColor: c.noticeFill ?? c.chipTint,
        }}
      >
        <Icon size={12} color={c.onNotice ?? c.ink} />
        <T size={11} style={{ fontFamily: fonts.bold, color: c.onNotice ?? c.ink }}>
          {tag}
        </T>
      </View>
      {!compact && (
        <T muted size={11}>
          Was {change.originalType ?? "unknown type"}
        </T>
      )}
    </View>
  );
}

/** "Change road type": opens the sheet for a segment. */
export function RoadChangeButton({ id, style }: { id: string; style?: ViewStyle }) {
  const has = useFlow((s) => Boolean(changeFor(s.settings, id)));
  return (
    <Button
      outline
      icon={PencilRuler}
      label={has ? "Edit road type change" : "Change road type"}
      onPress={() => useFlow.getState().set({ roadChangeFor: id })}
      style={style}
    />
  );
}

/** The "Change road type" sheet (root layout), for `roadChangeFor`. */
export function RoadChangeSheet() {
  const id = useFlow((s) => s.roadChangeFor);
  const segment = useFlow((s) => s.results?.segments.find((x) => x.id === id));
  const close = () => useFlow.getState().set({ roadChangeFor: null });
  return (
    <Sheet title="Change road type" visible={Boolean(id && segment)} onClose={close}>
      {id && segment ? <RoadChangeForm key={id} segment={segment} close={close} /> : null}
    </Sheet>
  );
}

function RoadChangeForm({ segment, close }: { segment: SegmentResult; close: () => void }) {
  const c = useTheme();
  const settings = useFlow((s) => s.settings);
  const id = segment.id;
  const mine = id ? settings.roadChanges?.[id] : undefined;
  const official = id ? settings.officialRoadChanges?.[id] : undefined;
  const level = levelOf(settings);
  // The road as it is without this person's change (official changes stay).
  const originalKey = segment?.roadChange?.originalType
    ? undefined
    : segment
      ? segmentTypeKey(segment)
      : undefined;
  const now = mine ?? official;
  const firstKey = now?.type ?? segmentTypeKey(segment) ?? "2-lane arterial";
  const [type, setType] = useState(firstKey);
  const [lanes, setLanes] = useState(
    String(now?.lanes ?? (firstKey === oneWayKey ? oneWayLanes(segment) : 2)),
  );
  const [reason, setReason] = useState(mine?.reason ?? "");
  const [start, setStart] = useState(mine?.start ?? "");
  const [end, setEnd] = useState(mine?.end ?? "");
  const [error, setError] = useState("");
  const laneCount = type === oneWayKey ? Number(lanes) : undefined;
  const next = type ? typeCapacity(type, level, laneCount && laneCount > 0 ? laneCount : 1) : { fellBack: false };
  const nowCapacity = segment.capacity;
  const before = segment.roadChange?.originalCapacity ?? nowCapacity;
  const nextVc = segment.maxVolume !== undefined && next.capacity ? segment.maxVolume / next.capacity : undefined;
  const change: RoadChange = { type, lanes: laneCount, reason, start: start.trim(), end: end.trim() };
  const save = () => {
    const problem = checkChange(change);
    if (problem) return setError(problem);
    useFlow.getState().saveRoadChange(segment.id, change);
    close();
  };
  return (
    <>
      <View style={{ gap: 12 }} testID="road-change-sheet">
        <T size={14} style={{ fontFamily: fonts.bold }}>{roadLabel(segment)}</T>
        <T size={13} testID="road-change-current">
          Current type: {segment.facility ?? typeLabel(originalKey)} · capacity {num(nowCapacity)} ({levelName(level)}) · V/C{" "}
          {vc2(segment.vc)}
        </T>
        {segment.roadChange && (
          <T muted size={12}>
            {changeTag(segment.roadChange)}. Original type: {segment.roadChange.originalType} · capacity {num(before)}
          </T>
        )}
        <T size={13} style={{ fontFamily: fonts.bold }}>New road type</T>
        <View accessibilityRole="radiogroup" style={{ gap: 6 }}>
          {roadTypes.map((t) => {
            const cap = typeCapacity(t.key, level, t.key === oneWayKey ? Math.max(1, laneCount || 1) : 1);
            const on = t.key === type;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                {...({ "aria-checked": on } as object)}
                testID={`road-type-${t.key}`}
                onPress={() => setType(t.key)}
                style={({ pressed }) => ({
                  minHeight: 48,
                  paddingHorizontal: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  borderRadius: 12,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? c.primaryOutline : c.inputBorder,
                  backgroundColor: c.surface,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <T size={13} style={{ flex: 1, fontFamily: on ? fonts.bold : fonts.body }}>{t.label}</T>
                <T muted size={12}>
                  {num(cap.capacity)}
                  {t.key === oneWayKey
                    ? ` (${Math.max(1, laneCount || 1)} lane${Math.max(1, laneCount || 1) === 1 ? "" : "s"})`
                    : ""}
                </T>
              </Pressable>
            );
          })}
        </View>
        {type === oneWayKey && (
          <Input
            testID="road-change-lanes"
            value={lanes}
            onChangeText={setLanes}
            keyboardType="number-pad"
            accessibilityLabel="Number of lanes (one-way)"
            placeholder="Lanes"
          />
        )}
        <View
          testID="road-change-preview"
          style={{ padding: 12, borderRadius: 14, backgroundColor: c.dataSurface, gap: 4 }}
        >
          <T size={13} style={{ fontFamily: fonts.bold }}>
            New capacity: {num(next.capacity)} · V/C {vc2(segment.vc)} → {vc2(nextVc)}
          </T>
          {next.fellBack && <T muted size={12}>{noLosCNote}</T>}
          <T muted size={12}>
            Every ward’s lists and the citywide lists re-rank when you save. This only shows the effect of a change.
          </T>
        </View>
        <Input
          testID="road-change-reason"
          value={reason}
          onChangeText={setReason}
          placeholder="Reason (optional)"
          accessibilityLabel="Reason (optional)"
        />
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Input
            testID="road-change-start"
            value={start}
            onChangeText={setStart}
            placeholder="Start date"
            accessibilityLabel="Start date (optional), YYYY-MM-DD"
            style={{ flex: 1, minWidth: 150 }}
          />
          <Input
            testID="road-change-end"
            value={end}
            onChangeText={setEnd}
            placeholder="End date"
            accessibilityLabel="End date (optional), YYYY-MM-DD"
            style={{ flex: 1, minWidth: 150 }}
          />
        </View>
        <T muted size={12}>
          Reason and dates are optional. Write dates as YYYY-MM-DD, e.g. 2027-03-01.
        </T>
        {error ? (
          <T size={12} style={{ color: c.dangerText }} accessibilityLiveRegion="polite">{error}</T>
        ) : null}
        <Button solid label="Save change" onPress={save} />
        {mine && (
          <Button
            outline
            label="Undo this change"
            onPress={() => {
              useFlow.getState().undoRoadChange(segment.id);
              close();
            }}
          />
        )}
        <Button outline label="Road changes page" icon={FlaskConical} onPress={() => { close(); router.push("/road-changes"); }} />
      </View>
    </>
  );
}
