// "What changed" after an import or loading a saved version (and from Menu →
// Data → What changed last update): top 10 moves, watch line and over
// capacity crossings, and newly ranked segments. Rows open the road page.
import { router } from "expo-router";
import { ChevronRight, FileSearch } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { displayRoad } from "../analysis/roads";
import type { RankKind } from "../analysis/types";
import {
  nothingChanged,
  type ChangeSummary,
  type TopTenMove,
} from "../analysis/whatChanged";
import {
  defaultWatchLine,
  formatWatchLine,
  overCapacityLabel,
} from "../config/watchLine";
import { openRoad } from "../services/roadLinks";
import { useFlow, useIsAdmin } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { Sheet } from "./Sheet";
import { Button, T } from "./ui";

const kindNames: Record<RankKind, string> = {
  combined: "Combined",
  vc: "V/C ratio",
  collisions: "Collisions",
};

const rank = (r?: number) => (r === undefined ? "not ranked" : `#${r}`);

export function describeWhen(at: string) {
  const d = new Date(at);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

export function WhatChangedSheet() {
  const open = useFlow((s) => s.changeOpen);
  const change = useFlow((s) => s.lastChange);
  // The last import's reports: every row, and why it was or wasn't used.
  const reports = useFlow((s) => s.lastImportReports ?? []);
  const admin = useIsAdmin();
  const close = () => useFlow.setState({ changeOpen: false });
  return (
    <Sheet title="What changed" visible={open} onClose={close}>
      {!change ? (
        <T muted size={14}>
          No updates yet. After you import new data or load a saved version,
          what changed shows here.
        </T>
      ) : (
        <>
          <ChangeBody change={change} onOpenRoad={close} />
          {admin &&
            reports.map((r) => (
              <Button
                key={r.id}
                outline
                icon={FileSearch}
                label={reports.length > 1 ? `See full report: ${r.fileName}` : "See full report"}
                onPress={() => {
                  close();
                  router.push({ pathname: "/import-report", params: { id: r.id } });
                }}
              />
            ))}
        </>
      )}
    </Sheet>
  );
}

function ChangeBody({
  change,
  onOpenRoad,
}: {
  change: ChangeSummary;
  onOpenRoad: () => void;
}) {
  const c = useTheme();
  const go = (id: string) => {
    onOpenRoad();
    setTimeout(() => openRoad(id), 250);
  };
  const scopes = [...new Set(change.topTen.map((t) => t.scope))];
  // The watch line used when this change was compared (older ones: 0.80).
  const watchLineLabel = formatWatchLine(change.watchLine ?? defaultWatchLine);
  return (
    <View style={{ gap: 16 }}>
      <T muted size={13}>
        {change.label} · {describeWhen(change.at)}. Compared with what was
        loaded before.
      </T>
      {nothingChanged(change) ? (
        <T size={14} style={{ lineHeight: 21 }}>
          Nothing changed: no road moved into or out of a top 10, none crossed
          the {watchLineLabel} watch line or {overCapacityLabel} over capacity,
          and no segment became newly ranked.
        </T>
      ) : null}

      {change.topTen.length > 0 && (
        <Group title="Top 10 changes">
          {scopes.map((scope) => (
            <View key={scope} style={{ gap: 6 }}>
              <T size={14} style={{ fontFamily: fonts.bold }}>
                {scope}
              </T>
              {change.topTen
                .filter((t) => t.scope === scope)
                .map((t) => (
                  <View key={t.kind} style={{ gap: 2 }}>
                    <T muted size={12} style={{ fontFamily: fonts.bold }}>
                      {kindNames[t.kind]}
                    </T>
                    {t.entered.map((m) => (
                      <MoveRow key={`in-${m.id}`} move={m} into onPress={go} />
                    ))}
                    {t.left.map((m) => (
                      <MoveRow key={`out-${m.id}`} move={m} onPress={go} />
                    ))}
                  </View>
                ))}
            </View>
          ))}
        </Group>
      )}

      {change.crossings.length > 0 && (
        <Group
          title={`Watch line (${watchLineLabel}) and over capacity (${overCapacityLabel})`}
        >
          {change.crossings.map((x) => (
            <RoadRow
              key={`${x.id}-${x.line}`}
              id={x.id}
              title={`${displayRoad(x.road)}${x.from && x.to ? `, ${displayRoad(x.from)} → ${displayRoad(x.to)}` : ""}`}
              detail={`${x.direction === "up" ? "Rose above" : "Fell below"} ${
                x.line === "over"
                  ? `over capacity (${overCapacityLabel})`
                  : `the watch line (${watchLineLabel})`
              }: V/C ${x.before.toFixed(2)} → ${x.after.toFixed(2)}`}
              onPress={go}
            />
          ))}
        </Group>
      )}

      {change.newlyRanked.length > 0 && (
        <Group title="Newly ranked (now have a traffic count)">
          {change.newlyRanked.map((n) => (
            <RoadRow
              key={n.id}
              id={n.id}
              title={`${displayRoad(n.road)}${n.from && n.to ? `, ${displayRoad(n.from)} → ${displayRoad(n.to)}` : ""}`}
              detail={`V/C ${n.vc.toFixed(2)}`}
              onPress={go}
            />
          ))}
        </Group>
      )}
      <T muted size={11} style={{ color: c.muted }}>
        Rankings themselves are unchanged by this summary; it only compares the
        two runs.
      </T>
    </View>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        gap: 10,
        padding: 14,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
      }}
    >
      <T heading size={16}>
        {title}
      </T>
      {children}
    </View>
  );
}

function MoveRow({
  move,
  into = false,
  onPress,
}: {
  move: TopTenMove;
  into?: boolean;
  onPress: (id: string) => void;
}) {
  return (
    <RoadRow
      id={move.id}
      title={`${into ? "In" : "Out"}: ${displayRoad(move.road)}${move.from && move.to ? `, ${displayRoad(move.from)} → ${displayRoad(move.to)}` : ""}`}
      detail={`${rank(move.before)} → ${rank(move.after)}`}
      onPress={onPress}
    />
  );
}

function RoadRow({
  id,
  title,
  detail,
  onPress,
}: {
  id: string;
  title: string;
  detail: string;
  onPress: (id: string) => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}. Opens road details`}
      onPress={() => onPress(id)}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1 }}>
        <T size={13} style={{ fontFamily: fonts.medium }}>
          {title}
        </T>
        <T muted size={12}>
          {detail}
        </T>
      </View>
      <ChevronRight size={16} color={c.muted} />
    </Pressable>
  );
}
