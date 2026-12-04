// The import preview for a raw count or crash file: what was found, the
// choices it needs (the year, history or rankings for an old year, replace
// or keep for a year already loaded), and what will change.
import { FileSearch, History, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import type { RankMove } from "../analysis/rawUpdate";
import type { RawChoice, RawPreview } from "../services/rawImport";
import { CleaningChoices } from "./CleaningChoices";
import { fonts, useTheme } from "../theme";
import { Button, Card, Row, T } from "./ui";

const n = (x: number) => x.toLocaleString("en-US");
const plural = (x: number, one: string, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;

export function RawPreviewCard({
  preview,
  choice,
  onChoose,
  onReport,
  onDownloadCleaning,
}: {
  preview: RawPreview;
  choice: RawChoice;
  onChoose: (choice: RawChoice) => void;
  /** Opens the full import report (every row, with its row number). */
  onReport?: () => void;
  /** "Download cleaning report" (every change in every file, as CSV). */
  onDownloadCleaning?: () => void;
}) {
  const c = useTheme();
  const [showUnmatched, setShowUnmatched] = useState(false);
  const pick = (
    options: { label: string; value: string; on: boolean }[],
    onPick: (value: string) => void,
    label: string,
  ) => (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.on }}
          onPress={() => onPick(o.value)}
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            borderRadius: 999,
            justifyContent: "center",
            borderWidth: 1,
            borderColor: o.on ? c.primaryOutline : c.border,
            backgroundColor: o.on ? c.primary : c.surface,
          }}
        >
          <T size={13} style={{ fontFamily: fonts.bold, color: o.on ? c.onPrimary : c.ink }}>
            {o.label}
          </T>
        </Pressable>
      ))}
    </View>
  );
  const reportButton = onReport && preview.report && (
    <Button outline icon={FileSearch} label="See full report" onPress={onReport} />
  );
  const cleaning = preview.report && (
    <CleaningChoices
      fileName={preview.name}
      changes={preview.report.changes}
      choices={choice.clean}
      onChange={(clean) => onChoose({ clean })}
      onDownload={onDownloadCleaning}
      testID={`cleaning-${preview.name}`}
    />
  );
  const moves = preview.report && <RankMoves moves={preview.report.moved.list} />;
  if (preview.kind === "crashes") {
    const r = preview.report;
    return (
      <Card>
        <T heading size={18}>
          Crash data
        </T>
        <T size={14} testID="raw-crash-summary">
          {`${plural(r.newCrashes, "new crash", "new crashes")}, ${plural(r.duplicates, "duplicate")} skipped, ${n(r.outsideNorman)} outside Norman`}
        </T>
        <T muted size={13}>
          {`${n(r.placed)} placed on a road segment · ${n(r.alreadyLoaded)} already loaded (not counted twice) · ${n(r.privateProperty)} parking-lot crashes left out`}
        </T>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {r.moved.segments
            ? `${plural(r.moved.segments, "segment")} change rank in ${plural(r.moved.wards, "ward")}`
            : "No ranks change"}
        </T>
        {moves}
        {cleaning}
        {reportButton}
      </Card>
    );
  }
  const r = preview.report;
  const fy = (y: number) => `FY${y}`;
  const thisYear = new Date().getFullYear();
  return (
    <Card>
      <T heading size={18}>
        {preview.year ? `${fy(preview.year)} traffic counts` : "Traffic counts"}
      </T>
      {preview.needsYear ? (
        <View style={{ gap: 8 }}>
          <T size={14}>Which year is this count?</T>
          {pick(
            Array.from({ length: 8 }, (_, i) => thisYear - 5 + i).map((y) => ({
              label: fy(y),
              value: String(y),
              on: choice.year === y,
            })),
            (v) => onChoose({ year: Number(v) }),
            "Count year",
          )}
        </View>
      ) : (
        <>
          {!!preview.yearFrom && (
            <T muted size={12}>{`Year from ${preview.yearFrom}.`}</T>
          )}
          {r && (
            <>
              <T size={14} testID="raw-count-summary">
                {`${fy(r.year)} traffic counts: ${plural(r.rows, "row")}, ${n(r.matched)} matched to segments, ${n(r.notMatched.length)} not matched`}
              </T>
              {r.notMatched.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowUnmatched((x) => !x)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <T size={13} style={{ color: c.primaryText, fontFamily: fonts.bold }}>
                    {showUnmatched ? "Hide the list" : "See the list"}
                  </T>
                </Pressable>
              )}
              {showUnmatched &&
                r.notMatched.slice(0, 40).map((u) => (
                  <T key={u.row} muted size={12}>
                    {`Row ${u.row}: ${u.road}${u.from || u.to ? ` (${u.from} → ${u.to})` : ""}. ${u.reason}.`}
                  </T>
                ))}
            </>
          )}
          {preview.exists && (
            <View style={{ gap: 6 }}>
              <T size={14}>{`${fy(preview.year!)} counts are already loaded. Replace ${fy(preview.year!)} counts or keep both?`}</T>
              {pick(
                [
                  { label: `Replace ${fy(preview.year!)} counts`, value: "replace", on: preview.sameYear === "replace" },
                  { label: "Keep both", value: "keep", on: preview.sameYear === "keep" },
                ],
                (v) => onChoose({ sameYear: v as "replace" | "keep" }),
                "Same year",
              )}
            </View>
          )}
          {preview.old && (
            <View style={{ gap: 6 }}>
              <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                <History size={16} color={c.muted} />
                <T size={14} style={{ flex: 1 }}>
                  {`${fy(preview.year!)} is older than the years already loaded.`}
                </T>
              </Row>
              {pick(
                [
                  { label: "Keep as history only", value: "history", on: preview.use === "history" },
                  { label: "Use in rankings", value: "rankings", on: preview.use === "rankings" },
                ],
                (v) => onChoose({ use: v as "history" | "rankings" }),
                "Old count year",
              )}
              {preview.use === "rankings" ? (
                <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                  <TriangleAlert size={16} color={c.dangerText} />
                  <T size={13} style={{ flex: 1, color: c.dangerText }}>
                    {`This may raise ranks based on ${preview.year} traffic.`}
                  </T>
                </Row>
              ) : (
                <T muted size={12}>
                  It shows in Year by year and on road pages, but doesn’t change the rankings.
                </T>
              )}
            </View>
          )}
          {r && (
            <T size={14} style={{ fontFamily: fonts.bold }}>
              {r.moved.segments
                ? `${plural(r.moved.segments, "segment")} change rank in ${plural(r.moved.wards, "ward")}`
                : "No ranks change"}
            </T>
          )}
          {moves}
          {cleaning}
          {reportButton}
        </>
      )}
    </Card>
  );
}

const listName = { vc: "V/C", collisions: "Collisions", combined: "Combined" } as const;
const rankText = (r?: number) => (r === undefined ? "not ranked" : `#${r}`);

/** The rank changes this import makes, ward by ward (the first few, then all). */
function RankMoves({ moves }: { moves: RankMove[] }) {
  const c = useTheme();
  const [all, setAll] = useState(false);
  if (!moves.length) return null;
  const shown = all ? moves.slice(0, 300) : moves.slice(0, 5);
  return (
    <View style={{ gap: 4 }} testID="raw-rank-moves">
      {shown.map((m) => (
        <T key={`${m.ward}|${m.list}|${m.id}`} muted size={12}>
          {`Ward ${m.ward} · ${listName[m.list]}: ${m.road} ${rankText(m.before)} → ${rankText(m.after)}`}
        </T>
      ))}
      {moves.length > 5 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll((x) => !x)}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <T size={13} style={{ color: c.primaryText, fontFamily: fonts.bold }}>
            {all ? "Show fewer" : `Show all rank changes (${n(moves.length)})`}
          </T>
        </Pressable>
      )}
    </View>
  );
}
