// A simple public landing page with the 24 ranked lists (8 wards × V/C,
// collisions, combined) from "Norman Ward Rankings (24 Lists).xlsx", and a
// call to open the app. Separate from the rest of the app: no loading
// screen, no tab bar, no Welcome, no store data. The numbers come from
// assets/data/derived/landing-rankings.json, built from the workbook by
// scripts/build-landing-rankings.cjs; nothing is recalculated here.
import { router } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { displayRoad } from "../analysis/roads";
import { useDesktopLayout } from "../components/desktopLayout";
import { OpenFileButton } from "../components/OpenFileButton";
import { RankShield } from "../components/RankShield";
import { safeTop } from "../components/safeTop";
import { Button, cardStyle, Logo, OnHeader, T } from "../components/ui";
import { VcChip } from "../components/decor";
import { creditsLines } from "../config/credits";
import {
  landingWards,
  type LandingRow as Row,
  type ListKind,
  listInfo,
} from "../config/landing";
import { wardRankingsXlsx } from "../services/bundledFiles";
import { fonts, useTheme } from "../theme";

const kinds: ListKind[] = ["combined", "vc", "collisions"];

/** Ranks shared by more than one row in a list (ties share a rank). */
const tiedRanks = (rows: Row[]) => {
  const seen = new Map<number, number>();
  rows.forEach((r) => seen.set(r.rank, (seen.get(r.rank) ?? 0) + 1));
  return new Set([...seen].filter(([, n]) => n > 1).map(([rank]) => rank));
};

const n = (x: number | undefined) =>
  x == null ? "N/A" : Math.round(x).toLocaleString("en-US");

export default function Landing() {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const insets = useSafeAreaInsets();
  const [ward, setWard] = useState(1);
  const [kind, setKind] = useState<ListKind>("combined");
  const data = landingWards.find((w) => w.ward === ward) ?? landingWards[0];
  const rows = data[kind];
  const ties = tiedRanks(rows);
  const totalRanked = landingWards.reduce((sum, w) => sum + w.combined.length, 0);
  const openApp = () => router.replace("/");
  const width = desktop ? 920 : undefined;
  const pad = desktop ? 32 : 16;

  return (
    <ScrollView
      testID="landing"
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}
    >
      {/* Hero, in the app's header color. */}
      <OnHeader.Provider value>
        <View
          style={{
            backgroundColor: c.header,
            paddingTop: safeTop(insets.top) as number,
            paddingHorizontal: pad,
            paddingBottom: desktop ? 48 : 28,
          }}
        >
          <View style={{ width: "100%", maxWidth: width, alignSelf: "center", gap: 18 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingTop: 16,
              }}
            >
              <Logo size={36} />
              <T heading size={20}>
                Norman Flow
              </T>
            </View>
            <View style={{ gap: 10, maxWidth: 640 }}>
              <T heading size={desktop ? 40 : 30} accessibilityRole="header">
                Norman road rankings, ward by ward
              </T>
              <T size={16} style={{ color: c.onHeaderMuted, lineHeight: 24 }}>
                Every ranked road segment in each of Norman’s 8 City Council
                wards, ranked three ways: traffic load (V/C ratio),
                police-recorded collisions, and the two combined.
              </T>
            </View>
            <View
              style={{
                flexDirection: desktop ? "row" : "column",
                gap: 12,
                alignItems: desktop ? "center" : "stretch",
              }}
            >
              <View testID="landing-cta">
                <Button
                  label="Open the Norman Flow app"
                  icon={ArrowRight}
                  onPress={openApp}
                />
              </View>
              <T size={13} style={{ color: c.onHeaderMuted }}>
                Maps, road details, crash data and the chatbot are in the app.
              </T>
            </View>
          </View>
        </View>
      </OnHeader.Provider>

      <View
        style={{
          width: "100%",
          maxWidth: width,
          alignSelf: "center",
          paddingHorizontal: pad,
          paddingTop: 24,
          gap: 24,
        }}
      >
        {/* Key numbers, counted from the workbook. */}
        <View style={{ flexDirection: "row", gap: 12 }}>
          {[
            ["8", "wards"],
            ["24", "ranked lists"],
            [String(totalRanked), "ward rankings"],
          ].map(([value, label]) => (
            <View
              key={label}
              style={{
                flex: 1,
                padding: 14,
                borderRadius: 16,
                backgroundColor: c.tileTint,
              }}
            >
              <T size={26} style={{ fontFamily: fonts.number, color: c.onTileTint }}>
                {value}
              </T>
              <T size={13} style={{ color: c.onTileTint }}>
                {label}
              </T>
            </View>
          ))}
        </View>

        {/* The lists. */}
        <View style={[cardStyle(c), { padding: desktop ? 24 : 16, gap: 16 }]}>
          <T heading size={22} accessibilityRole="header">
            The rankings
          </T>
          <View style={{ gap: 8 }}>
            <T size={13} muted>
              Ward
            </T>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Ward"
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
            >
              {landingWards.map((w) => {
                const on = w.ward === ward;
                return (
                  <Pressable
                    key={w.ward}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`Ward ${w.ward}`}
                    onPress={() => setWard(w.ward)}
                    style={{
                      // Phones: an even 4 × 2 grid.
                      minWidth: desktop ? 72 : 44,
                      flexBasis: desktop ? undefined : "22%",
                      flexGrow: desktop ? 0 : 1,
                      minHeight: 44,
                      paddingHorizontal: 10,
                      borderRadius: 14,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: 1,
                      borderColor: on ? c.primaryOutline : c.border,
                      backgroundColor: on ? c.primary : c.surface,
                    }}
                  >
                    <T
                      size={15}
                      style={{
                        fontFamily: fonts.bold,
                        color: on ? c.onPrimary : c.ink,
                      }}
                    >
                      {desktop ? `Ward ${w.ward}` : String(w.ward)}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <T size={13} muted>
              List
            </T>
            <View
              accessibilityRole="tablist"
              style={{
                flexDirection: "row",
                padding: 4,
                gap: 4,
                borderRadius: 999,
                backgroundColor: c.dataSurface,
              }}
            >
              {kinds.map((k) => {
                const on = k === kind;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => setKind(k)}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 999,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: on ? c.primary : "transparent",
                    }}
                  >
                    <T
                      size={14}
                      style={{
                        fontFamily: fonts.bold,
                        color: on ? c.onPrimary : c.ink,
                      }}
                    >
                      {listInfo[k].label}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            <T size={13} muted style={{ lineHeight: 19 }}>
              {listInfo[kind].about}
            </T>
          </View>

          <View style={{ gap: 2 }}>
            <T heading size={17} testID="landing-list-title">
              {`Ward ${ward} · ${listInfo[kind].label}`}
            </T>
            <T size={12} muted>
              {data.summary}
            </T>
          </View>

          <View testID="landing-rows">
            {rows.map((r, i) => (
              <View
                key={`${r.rank}-${r.road}-${r.segment}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingVertical: 10,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.divider,
                }}
              >
                <RankShield rank={r.rank} tied={ties.has(r.rank)} width={34} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} style={{ fontFamily: fonts.bold }}>
                    {displayRoad(r.road)}
                  </T>
                  <T size={13} muted>
                    {r.segment}
                  </T>
                </View>
                <Value kind={kind} row={r} desktop={desktop} />
              </View>
            ))}
          </View>
          <T size={12} muted style={{ lineHeight: 18 }}>
            Ranked lists only: they show where traffic load and
            police-recorded collisions are highest, not which projects to
            fund. Ties share a rank.
          </T>
          <View style={{ alignSelf: "flex-start" }}>
            <OpenFileButton file={wardRankingsXlsx} />
          </View>
        </View>

        {/* Call to action. */}
        <View
          style={{
            borderRadius: 20,
            padding: desktop ? 28 : 20,
            gap: 12,
            backgroundColor: c.header,
          }}
        >
          <OnHeader.Provider value>
            <T heading size={22}>
              See it on the map
            </T>
            <T size={15} style={{ color: c.onHeaderMuted, lineHeight: 22 }}>
              Open Norman Flow to see every road on a map of the wards, open a
              road for its traffic counts and crashes by year, compare two
              roads, and ask the chatbot about the data.
            </T>
          </OnHeader.Provider>
          <View style={{ alignSelf: desktop ? "flex-start" : "stretch" }}>
            <Button label="Open the app" icon={ArrowRight} onPress={openApp} />
          </View>
        </View>

        <View style={{ alignItems: "center", gap: 2 }}>
          {creditsLines.map((line) => (
            <T key={line} size={12} muted>
              {line}
            </T>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

/** The number(s) for a row, by list. */
function Value({
  kind,
  row,
  desktop,
}: {
  kind: ListKind;
  row: Row;
  desktop: boolean;
}) {
  const c = useTheme();
  if (kind === "vc")
    return (
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        <VcChip value={row.vc} />
        {desktop && (
          <T size={12} muted>
            {`${n(row.volume)} a day · capacity ${n(row.capacity)}`}
          </T>
        )}
      </View>
    );
  if (kind === "collisions")
    return (
      <View style={{ alignItems: "flex-end" }}>
        <T size={18} style={{ fontFamily: fonts.number }}>
          {n(row.collisions)}
        </T>
        <T size={12} muted>
          crashes
        </T>
      </View>
    );
  return (
    <View style={{ alignItems: "flex-end" }}>
      <T size={18} style={{ fontFamily: fonts.number }}>
        {String(row.score ?? "N/A")}
      </T>
      <T size={12} style={{ color: c.muted }}>
        {`V/C #${row.vcRank} + crashes #${row.collisionRank}`}
      </T>
    </View>
  );
}
