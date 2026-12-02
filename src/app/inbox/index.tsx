// The admin inbox: feedback from citizens, newest first, like email. Unread
// rows are bold. Filters (All, Unread, each category, Archived) and search.
// New messages arrive without reloading (Supabase Realtime, plus a refresh
// when the page opens). Select reports to email, share or download them, or
// export every report in the filter as CSV. City admins only: everyone else
// sees a note.
import { router, useFocusEffect } from "expo-router";
import { Check, CheckSquare, ImageIcon, RefreshCw } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { AdminOnly } from "../../components/AdminOnly";
import { ChipRow } from "../../components/ChipRow";
import { InfoPage, Paragraph } from "../../components/InfoPage";
import { ShareActions } from "../../components/ReportShare";
import { TourSpot } from "../../components/TourSpot";
import { Button, FullSection, IconButton, Input, T } from "../../components/ui";
import {
  categoryLabel,
  type Feedback,
  feedbackCategories,
  filterInbox,
  firstLine,
  type InboxFilter,
  listFeedback,
  loadErrorParts,
  photoUrls,
  shortDate,
  watchFeedback,
} from "../../services/feedback";
import { useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

export default function InboxPage() {
  return (
    <AdminOnly title="Inbox">
      <Inbox />
    </AdminOnly>
  );
}

function Inbox() {
  const c = useTheme();
  const [items, setItems] = useState<Feedback[] | null>(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [query, setQuery] = useState("");
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const load = useCallback(() => {
    listFeedback()
      .then((rows) => {
        setItems(rows);
        setError("");
        setDetail("");
        useFlow.setState({
          inboxUnread: rows.filter((r) => r.status === "new").length,
        });
      })
      .catch((e: unknown) => {
        const parts = loadErrorParts(e);
        setError(parts.message);
        setDetail(parts.detail);
      });
  }, []);
  // Refresh when the page opens (and after a message is opened).
  useFocusEffect(load);
  // New or changed feedback shows up without reloading.
  useEffect(() => watchFeedback(load), [load]);
  // A thumbnail of the first photo, through short-lived signed links.
  useEffect(() => {
    const need = (items ?? []).filter(
      (f) => f.photo_paths.length && !thumbs[f.id],
    );
    if (!need.length) return;
    photoUrls(need.map((f) => f.photo_paths[0])).then((urls) =>
      setThumbs((t) => ({
        ...t,
        ...Object.fromEntries(need.map((f, i) => [f.id, urls[i]]).filter(([, u]) => u)),
      })),
    );
  }, [items, thumbs]);
  const shown = useMemo(
    () => filterInbox(items ?? [], filter, query),
    [items, filter, query],
  );
  const unread = (items ?? []).filter((f) => f.status === "new").length;
  // Select reports to pass along together.
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const selected = useMemo(
    () => shown.filter((f) => picked.includes(f.id)),
    [shown, picked],
  );
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <InfoPage
      title="Inbox"
      intro={`Feedback sent to the City from this app${items ? ` · ${unread} unread` : ""}.`}
    >
      <TourSpot id="inbox-list" style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Input
              search
              value={query}
              onChangeText={setQuery}
              placeholder="Search the inbox"
              accessibilityLabel="Search the inbox"
            />
          </View>
          <IconButton icon={RefreshCw} label="Refresh the inbox" onPress={load} />
        </View>
        <ChipRow
          label="Filter"
          options={(
            [
              ["all", "All"],
              ["unread", `Unread${unread ? ` (${unread})` : ""}`],
              ...feedbackCategories.map((cat) => [cat.id, cat.label]),
              ["archived", "Archived"],
            ] as [InboxFilter, string][]
          ).map(([key, label]) => ({
            key,
            label,
            active: filter === key,
            onPress: () => setFilter(key),
          }))}
        />
      </TourSpot>
      {!!items?.length && (
        <FullSection style={{ gap: 12 }} testID="inbox-share">
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <T size={15} style={{ flex: 1, minWidth: 140, fontFamily: fonts.bold }}>
              {selecting
                ? `${selected.length} selected`
                : "Pass reports along"}
            </T>
            {selecting && (
              <Button
                outline
                label={selected.length === shown.length && shown.length ? "Clear" : "Select all"}
                onPress={() =>
                  setPicked(
                    selected.length === shown.length ? [] : shown.map((f) => f.id),
                  )
                }
              />
            )}
            <Button
              outline
              icon={selecting ? undefined : CheckSquare}
              label={selecting ? "Done" : "Select"}
              onPress={() => {
                setSelecting(!selecting);
                setPicked([]);
              }}
            />
          </View>
          {!selecting && (
            <T muted size={13}>
              Select reports to email, share or download them. Export CSV takes
              every report in this filter.
            </T>
          )}
          <ShareActions items={selected} csvItems={shown} />
        </FullSection>
      )}
      {!!error && (
        <T size={14} style={{ color: c.dangerText }}>
          {error}
        </T>
      )}
      {!!detail && (
        <T muted size={12} testID="inbox-error-detail">
          {detail}
        </T>
      )}
      {items === null && !error ? (
        <Paragraph>Loading…</Paragraph>
      ) : shown.length === 0 ? (
        <Paragraph>
          {query
            ? "No messages match your search."
            : filter === "archived"
              ? "No archived messages."
              : "No messages here."}
        </Paragraph>
      ) : (
        <FullSection style={{ paddingVertical: 0 }}>
          {shown.map((f, i) => (
            <InboxRow
              key={f.id}
              item={f}
              thumb={thumbs[f.id]}
              first={i === 0}
              selecting={selecting}
              checked={picked.includes(f.id)}
              onToggle={() => toggle(f.id)}
            />
          ))}
        </FullSection>
      )}
    </InfoPage>
  );
}

function InboxRow({
  item: f,
  thumb,
  first,
  selecting,
  checked,
  onToggle,
}: {
  item: Feedback;
  thumb?: string;
  first: boolean;
  selecting: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const c = useTheme();
  const unread = f.status === "new";
  const weight = unread ? fonts.bold : fonts.body;
  return (
    <Pressable
      accessibilityRole={selecting ? "checkbox" : "link"}
      accessibilityState={selecting ? { checked } : undefined}
      aria-checked={selecting ? checked : undefined}
      accessibilityLabel={`${selecting ? "Select: " : ""}${unread ? "Unread. " : ""}${f.subject || categoryLabel(f.category)}, ${categoryLabel(f.category)}, ${shortDate(f.created_at)}`}
      testID={`inbox-row-${f.id}`}
      onPress={() =>
        selecting
          ? onToggle()
          : router.push({ pathname: "/inbox/[id]", params: { id: f.id } })
      }
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 12,
        paddingVertical: 12,
        borderTopWidth: first ? 0 : 1,
        borderColor: c.divider,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {selecting ? (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            borderWidth: 2,
            marginTop: 1,
            borderColor: checked ? c.primary : c.muted,
            backgroundColor: checked ? c.primary : c.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {checked && <Check size={16} color={c.onPrimary} strokeWidth={3} />}
        </View>
      ) : (
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            marginTop: 7,
            backgroundColor: unread ? c.primaryText : "transparent",
          }}
        />
      )}
      <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <T size={15} numberOfLines={1} style={{ flex: 1, fontFamily: weight }}>
            {f.subject || categoryLabel(f.category)}
          </T>
          <T muted size={12} style={{ fontFamily: weight }}>
            {shortDate(f.created_at)}
          </T>
        </View>
        <T muted size={12}>
          {categoryLabel(f.category)}
          {f.name ? ` · ${f.name}` : " · Guest"}
          {f.edited_at ? " · Edited" : ""}
        </T>
        <T size={13} numberOfLines={1} style={{ color: unread ? c.ink : c.muted }}>
          {firstLine(f.message)}
        </T>
      </View>
      {f.photo_paths.length > 0 &&
        (thumb ? (
          <Image
            source={{ uri: thumb }}
            accessibilityLabel="Photo"
            style={{ width: 52, height: 52, borderRadius: 10 }}
          />
        ) : (
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 10,
              backgroundColor: c.dataSurface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ImageIcon size={18} color={c.muted} />
          </View>
        ))}
    </Pressable>
  );
}
