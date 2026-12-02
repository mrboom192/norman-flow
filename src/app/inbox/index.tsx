// The admin Inbox: every message sent to the City, newest first, for every
// admin (including admins added later). Read, archived, starred, notes and
// deleted are each admin's own (src/analysis/inboxState.ts): one admin's
// actions never change another admin's inbox, and the shared message is
// never deleted. Views: Inbox, Starred, Archived, Deleted (30 days). Select
// for bulk actions and Email / Share / PDF / CSV; the Inbox menu deletes
// messages before a date or empties Deleted. New messages arrive live,
// unread for each admin. City admins only: everyone else sees a note.
import { router, useFocusEffect } from "expo-router";
import {
  Archive,
  Check,
  CheckSquare,
  ImageIcon,
  Inbox as InboxIcon,
  Mail,
  MailOpen,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  Star,
  StickyNote,
  Trash2,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, View } from "react-native";
import {
  beforeDate,
  deletedDays,
  deletedDaysLeft,
  type InboxAction,
  type InboxView,
  inboxViews,
  inView,
  messages,
  parseDay,
  sharedNote,
  unreadIn,
} from "../../analysis/inboxState";
import { AdminOnly } from "../../components/AdminOnly";
import { UndoToast, useAdminInbox } from "../../components/AdminInbox";
import { ChipRow } from "../../components/ChipRow";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { InfoPage, Paragraph } from "../../components/InfoPage";
import { ContactCheckbox, ShareActions } from "../../components/ReportShare";
import { Sheet } from "../../components/Sheet";
import { TourSpot } from "../../components/TourSpot";
import {
  Button,
  FullSection,
  IconButton,
  Input,
  T,
} from "../../components/ui";
import {
  categoryLabel,
  feedbackCategories,
  filterInbox,
  firstLine,
  type InboxFilter,
  type InboxMessage,
  photoUrls,
  shortDate,
} from "../../services/feedback";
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
  const { items, error, detail, load, act } = useAdminInbox();
  const [view, setView] = useState<InboxView>("inbox");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [query, setQuery] = useState("");
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  // Refresh when the page opens (and after a message is opened).
  useFocusEffect(load);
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
    () => filterInbox(items ?? [], view, filter, query),
    [items, view, filter, query],
  );
  const states = (items ?? []).map((m) => m.state);
  const unread = unreadIn(states, "inbox");
  const deleted = (items ?? []).filter((m) => inView(m.state, "deleted"));

  // Select messages to act on together.
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const selected = useMemo(
    () => shown.filter((f) => picked.includes(f.id)),
    [shown, picked],
  );
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const bulk = async (action: InboxAction) => {
    await act(selected.map((f) => f.id), action);
    setPicked([]);
  };
  const changeView = (v: InboxView) => {
    setView(v);
    setPicked([]);
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const none = !selected.length;

  return (
    <View style={{ flex: 1 }}>
      <InfoPage
        title="Inbox"
        intro={`Feedback sent to the City from this app${items ? ` · ${unread} unread` : ""}. ${sharedNote}`}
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
            <IconButton
              icon={MoreHorizontal}
              label="Inbox menu"
              onPress={() => setMenuOpen(true)}
            />
          </View>
          <ChipRow
            label="View"
            options={inboxViews.map((v) => {
              const n = v.id === "deleted" ? 0 : unreadIn(states, v.id);
              return {
                key: v.id,
                label: `${v.label}${n ? ` (${n})` : ""}`,
                active: view === v.id,
                onPress: () => changeView(v.id),
              };
            })}
          />
          <ChipRow
            label="Filter"
            options={(
              [
                ["all", "All"],
                ["unread", "Unread"],
                ...feedbackCategories.map((cat) => [cat.id, cat.label]),
              ] as [InboxFilter, string][]
            ).map(([key, label]) => ({
              key,
              label,
              active: filter === key,
              onPress: () => setFilter(key),
            }))}
          />
        </TourSpot>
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

        {!!items?.length && (
          <FullSection style={{ gap: 12 }} testID="inbox-share">
            <View
              style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}
            >
              <T size={15} style={{ flex: 1, minWidth: 140, fontFamily: fonts.bold }}>
                {selecting ? `${selected.length} selected` : messages(shown.length)}
              </T>
              {selecting && (
                <Button
                  outline
                  label={selected.length === shown.length && shown.length ? "Clear" : "Select all"}
                  onPress={() =>
                    setPicked(selected.length === shown.length ? [] : shown.map((f) => f.id))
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
            {selecting && (
              <View testID="inbox-bulk" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {view === "deleted" ? (
                  <Button outline icon={RotateCcw} label="Restore" disabled={none} onPress={() => bulk("restore")} />
                ) : (
                  <>
                    <Button outline icon={MailOpen} label="Mark read" disabled={none} onPress={() => bulk("read")} />
                    <Button outline icon={Mail} label="Mark unread" disabled={none} onPress={() => bulk("unread")} />
                    {view === "archived" ? (
                      <Button outline icon={InboxIcon} label="Unarchive" disabled={none} onPress={() => bulk("unarchive")} />
                    ) : (
                      <Button outline icon={Archive} label="Archive" disabled={none} onPress={() => bulk("archive")} />
                    )}
                    {view === "starred" ? (
                      <Button outline icon={Star} label="Unstar" disabled={none} onPress={() => bulk("unstar")} />
                    ) : (
                      <Button outline icon={Star} label="Star" disabled={none} onPress={() => bulk("star")} />
                    )}
                    <Button outline danger icon={Trash2} label="Delete" disabled={none} onPress={() => bulk("delete")} />
                  </>
                )}
              </View>
            )}
            {!selecting && (
              <T muted size={13}>
                Select messages to change them together, or to email, share or
                download them. Export CSV takes every message in this view.
              </T>
            )}
            <ShareActions items={selected} csvItems={shown} />
          </FullSection>
        )}

        {items === null && !error ? (
          <Paragraph>Loading…</Paragraph>
        ) : shown.length === 0 ? (
          <Paragraph>
            {query
              ? "No messages match your search."
              : view === "deleted"
                ? `Nothing in Deleted. Deleted messages stay here for ${deletedDays} days.`
                : view === "archived"
                  ? "No archived messages."
                  : view === "starred"
                    ? "No starred messages."
                    : "No messages here."}
          </Paragraph>
        ) : (
          <FullSection style={{ paddingVertical: 0 }}>
            {shown.map((f, i) => (
              <InboxRow
                key={f.id}
                item={f}
                view={view}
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

      <InboxMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        items={items ?? []}
        deletedCount={deleted.length}
        onDeleteBefore={(ids) => act(ids, "delete")}
        onEmptyDeleted={() => {
          setMenuOpen(false);
          setEmptyOpen(true);
        }}
      />
      <ConfirmDialog
        visible={emptyOpen}
        title="Empty Deleted?"
        body={`${messages(deleted.length)} will be removed from your inbox for good. Other admins keep them.`}
        onDismiss={() => setEmptyOpen(false)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setEmptyOpen(false) },
          {
            label: "Empty Deleted",
            tone: "destructive",
            disabled: !deleted.length,
            onPress: () => {
              setEmptyOpen(false);
              void act(deleted.map((m) => m.id), "purge");
            },
          },
        ]}
      />
      <UndoToast />
    </View>
  );
}

/** The Inbox menu: delete messages before a date, empty Deleted. */
function InboxMenu({
  visible,
  onClose,
  items,
  deletedCount,
  onDeleteBefore,
  onEmptyDeleted,
}: {
  visible: boolean;
  onClose: () => void;
  items: InboxMessage[];
  deletedCount: number;
  onDeleteBefore: (ids: string[]) => Promise<void>;
  onEmptyDeleted: () => void;
}) {
  const c = useTheme();
  const [day, setDay] = useState("");
  const [onlyRead, setOnlyRead] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const date = parseDay(day);
  const matches = date ? beforeDate(items, date, onlyRead) : [];
  const close = () => {
    setConfirm(false);
    onClose();
  };
  return (
    <>
      <Sheet title="Inbox menu" visible={visible && !confirm} onClose={close}>
        <View style={{ gap: 12 }} testID="inbox-menu">
          <T size={15} style={{ fontFamily: fonts.bold }}>
            Delete messages before a date
          </T>
          <Input
            value={day}
            onChangeText={setDay}
            placeholder="YYYY-MM-DD"
            accessibilityLabel="Delete messages sent before this date (YYYY-MM-DD)"
            autoCapitalize="none"
            autoCorrect={false}
            testID="delete-before-date"
          />
          <ContactCheckbox
            checked={onlyRead}
            onChange={setOnlyRead}
            label="Only messages I’ve already read"
            hideNote
          />
          <T
            size={13}
            testID="delete-before-count"
            style={{ color: day && !date ? c.dangerText : c.muted }}
          >
            {!day
              ? "Enter a date to see how many messages that removes from your inbox."
              : !date
                ? "Use a date like 2026-11-30."
                : `${messages(matches.length)} sent before ${day} will move to Deleted in your inbox only. Other admins keep them.`}
          </T>
          <Button
            danger
            icon={Trash2}
            label={matches.length ? `Delete ${messages(matches.length)}` : "Delete"}
            disabled={!matches.length}
            onPress={() => setConfirm(true)}
          />
          <View style={{ height: 1, backgroundColor: c.divider }} />
          <Button
            outline
            danger
            icon={Trash2}
            label={`Empty Deleted (${deletedCount})`}
            disabled={!deletedCount}
            onPress={onEmptyDeleted}
          />
          <T muted size={12}>
            {sharedNote} Deleted messages stay in Deleted for {deletedDays} days.
          </T>
        </View>
      </Sheet>
      <ConfirmDialog
        visible={visible && confirm}
        title={`Delete ${messages(matches.length)} from your inbox?`}
        body={`They move to Deleted for ${deletedDays} days, and you can restore them. Other admins keep them.`}
        onDismiss={() => setConfirm(false)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setConfirm(false) },
          {
            label: "Delete",
            tone: "destructive",
            onPress: () => {
              const ids = matches.map((m) => m.id);
              setDay("");
              close();
              void onDeleteBefore(ids);
            },
          },
        ]}
      />
    </>
  );
}

function InboxRow({
  item: f,
  view,
  thumb,
  first,
  selecting,
  checked,
  onToggle,
}: {
  item: InboxMessage;
  view: InboxView;
  thumb?: string;
  first: boolean;
  selecting: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const c = useTheme();
  const unread = !f.state.read_at;
  const weight = unread ? fonts.bold : fonts.body;
  return (
    <Pressable
      accessibilityRole={selecting ? "checkbox" : "link"}
      accessibilityState={selecting ? { checked } : undefined}
      aria-checked={selecting ? checked : undefined}
      accessibilityLabel={`${selecting ? "Select: " : ""}${unread ? "Unread. " : ""}${f.state.starred ? "Starred. " : ""}${f.subject || categoryLabel(f.category)}, ${categoryLabel(f.category)}, ${shortDate(f.created_at)}`}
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
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          {f.state.starred && (
            <Star size={14} color={c.primaryText} fill={c.primaryText} />
          )}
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
          {view === "deleted" ? ` · ${deletedDaysLeft(f.state)} days left` : ""}
        </T>
        <T size={13} numberOfLines={1} style={{ color: unread ? c.ink : c.muted }}>
          {firstLine(f.message)}
        </T>
        {!!f.state.note && (
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <StickyNote size={12} color={c.muted} />
            <T muted size={12} numberOfLines={1} style={{ flex: 1 }}>
              {f.state.note}
            </T>
          </View>
        )}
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
