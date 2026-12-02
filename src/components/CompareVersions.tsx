// The floating Compare button (Menu → Update data → Compare versions, City
// admins): shows which version is on screen ("Viewing: Added 2028") and opens
// a sheet to switch the whole app between versions, or to see two versions
// side by side. Switching fades the app briefly so the change is easy to see.
import { GitCompare } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Animated, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { roadLabel } from "../analysis/chatRoads";
import { rankMove, rankSnapshot, moveText } from "../analysis/rankMoves";
import {
  dataVersions,
  versionResults,
  viewVersion,
} from "../services/compareVersions";
import { useFlow, useIsAdmin } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { useReducedMotion } from "./motion";
import { RankShield } from "./RankShield";
import { Sheet } from "./Sheet";
import { T } from "./ui";

export function CompareVersionsButton() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const admin = useIsAdmin();
  const on = useFlow((s) => s.compareMode);
  const files = useFlow((s) => s.files);
  const view = useFlow((s) => s.compareView);
  const [open, setOpen] = useState(false);
  const versions = useMemo(() => dataVersions(files), [files]);
  const current = view?.index ?? versions.length - 1;
  const label = versions[current]?.label ?? "";
  // A short fade over the app when the version changes.
  const reduced = useReducedMotion();
  const [flash] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    flash.setValue(0.55);
    const anim = Animated.timing(flash, { toValue: 0, duration: 450, useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [current, flash, reduced]);
  if (!admin || !on) return null;
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: c.primaryTint,
          opacity: flash,
          zIndex: 40,
        }}
      />
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          right: 16,
          bottom: insets.bottom + 140,
          alignItems: "flex-end",
          gap: 6,
          zIndex: 45,
        }}
      >
        <View
          testID="compare-viewing"
          style={{
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: c.surface,
            boxShadow: c.floatShadow,
          }}
        >
          <T size={12} style={{ fontFamily: fonts.bold }}>
            {`Viewing: ${label}`}
          </T>
        </View>
        <Pressable
          testID="compare-button"
          accessibilityRole="button"
          accessibilityLabel={`Compare versions. Viewing ${label}`}
          onPress={() => setOpen(true)}
          style={({ pressed }) => ({
            minHeight: 48,
            paddingHorizontal: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            borderRadius: 999,
            backgroundColor: c.primary,
            borderWidth: 2,
            borderColor: c.primaryOutline,
            boxShadow: c.floatShadow,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <GitCompare size={18} color={c.onPrimary} />
          <T size={14} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
            Compare
          </T>
        </Pressable>
      </View>
      <Sheet title="Compare versions" visible={open} onClose={() => setOpen(false)}>
        <ComparePanel current={current} />
      </Sheet>
    </>
  );
}

function ComparePanel({ current }: { current: number }) {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const versions = useMemo(() => dataVersions(files), [files]);
  const [a, setA] = useState(Math.max(0, current - 1));
  const [b, setB] = useState(current);
  const [ward, setWard] = useState(useFlow.getState().ward || 1);
  const side = useMemo(() => {
    const before = versionResults(versions[a]);
    const after = versionResults(versions[b]);
    return {
      before: before.wards[ward]?.combined.slice(0, 10) ?? [],
      after: after.wards[ward]?.combined.slice(0, 10) ?? [],
      snapshot: rankSnapshot(before),
    };
  }, [versions, a, b, ward]);
  const chips = (value: number, onChange: (i: number) => void, label: string) => (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {versions.map((v) => {
        const on = v.index === value;
        return (
          <Pressable
            key={v.index}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(v.index)}
            style={{
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 999,
              justifyContent: "center",
              borderWidth: 1,
              borderColor: on ? c.primaryOutline : c.border,
              backgroundColor: on ? c.primary : c.surface,
            }}
          >
            <T size={13} style={{ fontFamily: fonts.bold, color: on ? c.onPrimary : c.ink }}>
              {v.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 16 }}>
      <View style={{ gap: 8 }}>
        <T heading size={16}>
          Show in the whole app
        </T>
        <T muted size={13}>
          Rankings, Home, the map, road pages, charts and the watch list switch to this version. Arrows show how ranks moved from the version before.
        </T>
        {chips(current, (i) => viewVersion(i), "Version shown in the app")}
      </View>
      <View style={{ gap: 8 }}>
        <T heading size={16}>
          Side by side
        </T>
        <T muted size={12}>Before</T>
        {chips(a, setA, "Before")}
        <T muted size={12}>After</T>
        {chips(b, setB, "After")}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((w) => (
            <Pressable
              key={w}
              accessibilityRole="radio"
              accessibilityState={{ checked: w === ward }}
              accessibilityLabel={`Ward ${w}`}
              onPress={() => setWard(w)}
              style={{
                minWidth: 44,
                minHeight: 44,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: w === ward ? c.primaryOutline : c.border,
                backgroundColor: w === ward ? c.primary : c.surface,
              }}
            >
              <T size={14} style={{ fontFamily: fonts.bold, color: w === ward ? c.onPrimary : c.ink }}>
                {String(w)}
              </T>
            </Pressable>
          ))}
        </View>
        <T muted size={12}>{`Ward ${ward} · Combined · top 10`}</T>
        <View style={{ flexDirection: "row", gap: 10 }} testID="compare-side-by-side">
          {(["before", "after"] as const).map((col) => (
            <View key={col} style={{ flex: 1, gap: 6 }}>
              <T size={12} style={{ fontFamily: fonts.bold }}>
                {versions[col === "before" ? a : b]?.label}
              </T>
              {side[col].map((r) => {
                const move = col === "after" ? rankMove(side.snapshot, ward, "combined", r.id, r.combinedRank) : undefined;
                return (
                  <View key={r.id} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <RankShield rank={r.combinedRank} width={26} />
                    <T size={12} style={{ flex: 1 }} numberOfLines={2}>
                      {roadLabel(r)}
                    </T>
                    {move && (
                      <T size={11} style={{ fontFamily: fonts.bold, color: move.kind === "down" ? c.dangerText : c.successText }}>
                        {moveText(move)}
                      </T>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
