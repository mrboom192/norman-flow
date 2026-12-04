// What an import cleans, on the import preview: a Summary (one line per kind
// of change, with its count) or Full details (every change, grouped by kind,
// searchable), with Accept / Keep original for each kind and each change.
// Accept is the default (the team's rules). Choices only affect this import;
// the admin's file is never changed. `readOnly` shows the same card with no
// buttons (the tour's sample and saved reports).
import { Download, Lock } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  canChoose,
  type CleanChange,
  type CleanChoices,
  chooseKind,
  chooseRow,
  cleanKinds,
  changeLine,
  groupChanges,
  keepAllOriginal,
  keeps,
  matchesSearch,
} from "../analysis/cleaning";
import { fonts, useTheme } from "../theme";
import { Button, Input, T } from "./ui";

const n = (x: number) => x.toLocaleString("en-US");
/** Rows shown in a collapsed group, and per "Show more" step once opened. */
const collapsedRows = 5;
const pageRows = 200;

function Choice({
  options,
  label,
  disabled,
}: {
  options: {
    label: string;
    on: boolean;
    onPress: () => void;
    testID?: string;
  }[];
  label: string;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
    >
      {options.map((o) => (
        <Pressable
          key={o.label}
          testID={o.testID}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.on, disabled }}
          aria-checked={o.on}
          disabled={disabled}
          onPress={o.onPress}
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            borderRadius: 999,
            justifyContent: "center",
            borderWidth: 1,
            borderColor: o.on ? c.primaryOutline : c.border,
            backgroundColor: o.on ? c.primary : c.surface,
            opacity: disabled ? 0.6 : 1,
          }}
        >
          <T
            size={13}
            style={{
              fontFamily: fonts.bold,
              color: o.on ? c.onPrimary : c.ink,
            }}
          >
            {o.label}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

/** "Can't be placed – no location", with its reason, where there's nothing to choose. */
function Fixed({ change }: { change: CleanChange }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
      <Lock size={14} color={c.muted} style={{ marginTop: 2 }} />
      <T muted size={12} style={{ flex: 1 }}>
        {cleanKinds[change.kind].fixed}
      </T>
    </View>
  );
}

export function CleaningChoices({
  fileName,
  changes,
  choices,
  onChange,
  onDownload,
  readOnly = false,
  testID,
}: {
  fileName: string;
  changes: CleanChange[];
  choices?: CleanChoices;
  onChange?: (choices: CleanChoices) => void;
  /** "Download cleaning report" (every change, as CSV). */
  onDownload?: () => void;
  readOnly?: boolean;
  testID?: string;
}) {
  const c = useTheme();
  const [view, setView] = useState<"summary" | "details">("summary");
  const [query, setQuery] = useState("");
  // Rows shown per opened group (collapsed groups show the first few).
  const [shown, setShown] = useState<Record<string, number>>({});
  const current = choices ?? {};
  const groups = groupChanges(changes, current);
  const choosable = changes.some((x) => canChoose(x.kind));
  const set = (next: CleanChoices) => onChange?.(next);
  const disabled = readOnly || !onChange;
  if (!changes.length)
    return (
      <View style={{ gap: 4 }} testID={testID}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          What the import cleaned
        </T>
        <T muted size={13}>
          Nothing needed cleaning in this file.
        </T>
      </View>
    );
  const kindButtons = (g: (typeof groups)[number]) => {
    const all = g.kept === g.changes.length;
    const none = g.kept === 0;
    return (
      <View style={{ gap: 4 }}>
        <Choice
          label={`${g.line}: accept or keep original`}
          disabled={disabled}
          options={[
            {
              label: "Accept",
              on: none,
              onPress: () => set(chooseKind(current, g.kind, false)),
              testID: `clean-accept-${g.kind}`,
            },
            {
              label: "Keep original",
              on: all,
              onPress: () => set(chooseKind(current, g.kind, true)),
              testID: `clean-keep-${g.kind}`,
            },
          ]}
        />
        {!none && !all && (
          <T size={12} style={{ color: c.primaryText }}>
            {`Original kept for ${n(g.kept)} of ${n(g.changes.length)}.`}
          </T>
        )}
        <T muted size={12}>
          {cleanKinds[g.kind].keepNote}
        </T>
      </View>
    );
  };
  const visible = (g: (typeof groups)[number]) =>
    query.trim() ? g.changes.filter((x) => matchesSearch(x, query)) : g.changes;
  const matches = groups.reduce((t, g) => t + visible(g).length, 0);
  return (
    <View style={{ gap: 12 }} testID={testID}>
      <T size={15} style={{ fontFamily: fonts.bold }}>
        What the import cleaned
      </T>
      {!readOnly && (
        <Choice
          label="Show"
          options={[
            {
              label: "Summary",
              on: view === "summary",
              onPress: () => setView("summary"),
              testID: "clean-view-summary",
            },
            {
              label: "Full details",
              on: view === "details",
              onPress: () => setView("details"),
              testID: "clean-view-details",
            },
          ]}
        />
      )}
      {choosable && !disabled && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button outline label="Accept all" onPress={() => set({})} />
          <Button
            outline
            label="Keep all original"
            onPress={() => set(keepAllOriginal(changes))}
          />
        </View>
      )}
      {view === "summary" ? (
        <View style={{ gap: 12 }} testID="clean-summary">
          {groups.map((g) => (
            <View
              key={g.kind}
              style={{ gap: 6 }}
              testID={`clean-group-${g.kind}`}
            >
              <T size={14} style={{ fontFamily: fonts.bold }}>
                {g.line}
              </T>
              {g.choosable ? (
                readOnly ? (
                  <T muted size={12}>
                    Accepted (you can keep the original)
                  </T>
                ) : (
                  kindButtons(g)
                )
              ) : (
                <>
                  <Fixed change={g.changes[0]} />
                  {!readOnly && (
                    <T muted size={12}>
                      {cleanKinds[g.kind].why}
                    </T>
                  )}
                </>
              )}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ gap: 14 }} testID="clean-details">
          <Input
            search
            placeholder="Search changes (row, street, accident number…)"
            value={query}
            onChangeText={setQuery}
            accessibilityLabel={`Search the changes in ${fileName}`}
            testID="clean-search"
          />
          {query.trim() && (
            <T muted size={12} accessibilityLiveRegion="polite">
              {matches
                ? `${n(matches)} ${matches === 1 ? "change matches" : "changes match"}`
                : "No changes match"}
            </T>
          )}
          {groups.map((g) => {
            const list = visible(g);
            if (!list.length) return null;
            const open = shown[g.kind] ?? 0;
            const count = open
              ? Math.min(list.length, open)
              : Math.min(list.length, collapsedRows);
            return (
              <View
                key={g.kind}
                style={{ gap: 8 }}
                testID={`clean-details-${g.kind}`}
              >
                <T size={14} style={{ fontFamily: fonts.bold }}>
                  {g.line}
                </T>
                {g.choosable && !disabled ? kindButtons(g) : null}
                {list.slice(0, count).map((x) => {
                  const kept = keeps(current, x.kind, x.row);
                  return (
                    <View
                      key={x.id}
                      testID={`clean-row-${x.id}`}
                      style={{
                        gap: 6,
                        paddingVertical: 8,
                        borderTopWidth: 1,
                        borderColor: c.divider,
                      }}
                    >
                      <T size={13}>{changeLine(x)}</T>
                      {!!x.original && (
                        <T muted size={12}>{`Original: ${x.original}`}</T>
                      )}
                      {g.choosable ? (
                        disabled ? null : (
                          <Choice
                            label={`Row ${x.row}: accept or keep original`}
                            options={[
                              {
                                label: "Accept",
                                on: !kept,
                                onPress: () =>
                                  set(chooseRow(current, x, false)),
                                testID: `clean-row-accept-${x.id}`,
                              },
                              {
                                label: "Keep original",
                                on: kept,
                                onPress: () => set(chooseRow(current, x, true)),
                                testID: `clean-row-keep-${x.id}`,
                              },
                            ]}
                          />
                        )
                      ) : (
                        <Fixed change={x} />
                      )}
                    </View>
                  );
                })}
                {count < list.length && (
                  <Pressable
                    accessibilityRole="button"
                    testID={`clean-more-${g.kind}`}
                    onPress={() =>
                      setShown((s) => ({
                        ...s,
                        [g.kind]: open ? open + pageRows : pageRows,
                      }))
                    }
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <T
                      size={13}
                      style={{ color: c.primaryText, fontFamily: fonts.bold }}
                    >
                      {open
                        ? `Show more (${n(list.length - count)} left)`
                        : `Show all (${n(list.length)})`}
                    </T>
                  </Pressable>
                )}
                {open > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShown((s) => ({ ...s, [g.kind]: 0 }))}
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <T
                      size={13}
                      style={{ color: c.primaryText, fontFamily: fonts.bold }}
                    >
                      Show fewer
                    </T>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}
      {onDownload && (
        <Button
          outline
          icon={Download}
          label="Download cleaning report"
          onPress={onDownload}
        />
      )}
    </View>
  );
}
