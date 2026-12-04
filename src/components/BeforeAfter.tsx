// "Before vs after" for a changed segment: V/C and its V/C, collision and
// combined ranks in each ward (and citywide), with and without the change.
// Shows the effect only; it never recommends construction or projects.
import { useMemo } from "react";
import { View } from "react-native";
import { ranksIn, withoutChanges } from "../analysis/roadChangeEffects";
import { changeTag } from "../analysis/roadChanges";
import { combine, useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

const vc2 = (v: number | undefined) => (v === undefined ? "N/A" : (Math.round(v * 100) / 100).toFixed(2));
const r = (v: number | undefined) => (v === undefined ? "–" : `#${v}`);
const n = (v: number | undefined) => (v === undefined ? "N/A" : Math.round(v).toLocaleString("en-US"));

export function BeforeAfter({ id }: { id: string }) {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  const settings = useFlow((s) => s.settings);
  const results = useFlow((s) => s.results);
  const after = results?.segments.find((s) => s.id === id);
  const before = useMemo(
    () => (after?.roadChange && files.length ? withoutChanges(combine(files), settings, id) : null),
    [after?.roadChange, files, settings, id],
  );
  if (!after?.roadChange || !before || !results) return null;
  const old = before.segments.find((s) => s.id === id);
  const scopes: (number | "all")[] = [...after.wards, "all"];
  const cell = { flex: 1, minWidth: 64 } as const;
  return (
    <View testID="before-after" style={{ gap: 8 }}>
      <T size={15} style={{ fontFamily: fonts.bold }}>
        Before vs after ({changeTag(after.roadChange)})
      </T>
      <T size={13}>
        {after.roadChange.originalType} → {after.facility}
      </T>
      <T size={13} testID="before-after-vc">
        Capacity {n(old?.capacity)} → {n(after.capacity)} · V/C {vc2(old?.vc)} → {vc2(after.vc)}
      </T>
      <View style={{ flexDirection: "row", gap: 8, paddingTop: 4 }}>
        <T muted size={12} style={{ ...cell, flex: 1.4 }}>Scope</T>
        <T muted size={12} style={cell}>V/C rank</T>
        <T muted size={12} style={cell}>Collisions</T>
        <T muted size={12} style={cell}>Combined</T>
      </View>
      {scopes.map((scope) => {
        const a = ranksIn(before, scope, id),
          b = ranksIn(results, scope, id);
        return (
          <View
            key={String(scope)}
            testID={`before-after-${scope}`}
            style={{ flexDirection: "row", gap: 8, paddingVertical: 6, borderTopWidth: 1, borderColor: c.divider }}
          >
            <T size={13} style={{ ...cell, flex: 1.4, fontFamily: fonts.medium }}>
              {scope === "all" ? "Citywide" : `Ward ${scope}`}
            </T>
            <T size={13} style={cell}>{`${r(a.vc)} → ${r(b.vc)}`}</T>
            <T size={13} style={cell}>{`${r(a.collisions)} → ${r(b.collisions)}`}</T>
            <T size={13} style={cell}>{`${r(a.combined)} → ${r(b.combined)}`}</T>
          </View>
        );
      })}
      <T muted size={12}>
        Without the change on the left, with it on the right. Collision ranks don’t depend on capacity.
      </T>
    </View>
  );
}
