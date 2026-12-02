// One feedback message (City admins only): the full text, sender (or
// "Guest"), date, road (linked to its page) or map pin, and photos that open
// full screen and swipe. Opening it marks it read for this admin. Actions:
// Mark read/unread, Star, Archive (or Move to inbox), Delete (or Restore),
// Reply by email, a private note, and Pass it along (Email, Share, PDF, CSV).
// Read, archived, starred, the note and deleted are this admin's own; the
// shared message is never deleted or changed.
import { router, useLocalSearchParams } from "expo-router";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Inbox as InboxIcon,
  Mail,
  MailOpen,
  MapPin,
  RotateCcw,
  Star,
  StickyNote,
  Trash2,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import { roadLabel } from "../../analysis/chatRoads";
import { deletedDaysLeft, sharedNote } from "../../analysis/inboxState";
import { AdminOnly } from "../../components/AdminOnly";
import { UndoToast, useAdminInbox } from "../../components/AdminInbox";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { ShareActions } from "../../components/ReportShare";
import { TourSpot } from "../../components/TourSpot";
import { Button, Input, T } from "../../components/ui";
import {
  categoryLabel,
  longDate,
  photoUrls,
  replyLink,
} from "../../services/feedback";
import { openExternal } from "../../services/network";
import { openRoad } from "../../services/roadLinks";
import { useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";

export default function MessagePage() {
  return (
    <AdminOnly title="Message">
      <Message />
    </AdminOnly>
  );
}

function Message() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const segments = useFlow((s) => s.results?.segments);
  // Every message with this admin's own state (read, archived, starred,
  // note, deleted); nothing here changes another admin's inbox.
  const { items, error, detail, act, saveNote } = useAdminInbox();
  const item = items?.find((m) => m.id === id);
  const [photos, setPhotos] = useState<string[]>([]);
  const [viewer, setViewer] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [noteStatus, setNoteStatus] = useState("");

  // Opening a message marks it read for this admin only (no toast).
  const markedRead = useRef(false);
  useEffect(() => {
    if (!item || markedRead.current) return;
    markedRead.current = true;
    if (!item.state.read_at) void act([item.id], "read", true);
  }, [item, act]);
  // The latest photos (an edit can add or remove them).
  const paths = item?.photo_paths.join("|") ?? "";
  useEffect(() => {
    if (!paths) return;
    let live = true;
    void photoUrls(paths.split("|")).then((urls) => live && setPhotos(urls));
    return () => {
      live = false;
    };
  }, [paths]);
  const road = useMemo(
    () => segments?.find((s) => s.id === item?.segment_key),
    [segments, item],
  );

  /** Delete or archive leaves the message: back to the list (Undo is there). */
  const leave = async (action: "archive" | "delete") => {
    if (!item) return;
    await act([item.id], action);
    if (router.canGoBack()) router.back();
    else router.replace("/inbox");
  };

  if (items === null && !error)
    return (
      <InfoPage title="Message">
        <Paragraph>Loading…</Paragraph>
      </InfoPage>
    );
  if (!item)
    return (
      <InfoPage title="Message">
        <Paragraph>{error || "This message isn’t in the inbox."}</Paragraph>
        {!!detail && (
          <T muted size={12} testID="inbox-error-detail">
            {detail}
          </T>
        )}
      </InfoPage>
    );

  const s = item.state;
  const reply = replyLink(item);
  const noteText = note ?? s.note ?? "";
  return (
    <View style={{ flex: 1 }}>
      <InfoPage title={item.subject || categoryLabel(item.category)}>
        <TourSpot id="inbox-message" style={{ gap: 16 }}>
          <InfoSection title="From" icon={null}>
            <T size={15} style={{ fontFamily: fonts.bold }}>
              {item.name || "Guest"}
            </T>
            {item.email && (
              <T muted size={14} selectable>
                {item.email}
              </T>
            )}
            <T muted size={13}>
              {longDate(item.created_at)} · {categoryLabel(item.category)}
              {s.starred ? " · Starred" : ""}
              {s.archived ? " · Archived" : ""}
              {s.deleted_at ? ` · Deleted (${deletedDaysLeft(s)} days left)` : ""}
            </T>
            {item.edited_at && (
              <T size={13} style={{ fontFamily: fonts.bold }}>
                Edited · {longDate(item.edited_at)}
              </T>
            )}
          </InfoSection>

          <InfoSection title="Message" icon={null}>
            <T size={15} selectable style={{ lineHeight: 22 }}>
              {item.message}
            </T>
          </InfoSection>

          {(item.segment_key || item.lat != null) && (
            <InfoSection title="Location" icon={null}>
              {item.segment_key && (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => road && openRoad(road.id)}
                  disabled={!road}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <T size={15} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
                    {road ? roadLabel(road) : item.segment_key}
                  </T>
                </Pressable>
              )}
              {item.lat != null && item.lng != null && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MapPin size={18} color={c.danger} />
                  <T size={14} style={{ flex: 1 }}>
                    {item.lat.toFixed(5)}, {item.lng.toFixed(5)}
                  </T>
                  <Button
                    outline
                    label="Open in Maps"
                    onPress={() =>
                      openExternal(
                        `https://www.google.com/maps/search/?api=1&query=${item.lat},${item.lng}`,
                        false,
                      )
                    }
                  />
                </View>
              )}
            </InfoSection>
          )}

          {item.photo_paths.length > 0 && (
            <InfoSection title={`Photos (${item.photo_paths.length})`} icon={null}>
              <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
                {photos.map((url, i) => (
                  <Pressable
                    key={url}
                    accessibilityRole="button"
                    accessibilityLabel={`Open photo ${i + 1} full screen`}
                    onPress={() => setViewer(i)}
                  >
                    <Image
                      source={{ uri: url }}
                      style={{ width: 104, height: 104, borderRadius: 12 }}
                    />
                  </Pressable>
                ))}
                {!photos.length && <Paragraph>Loading photos…</Paragraph>}
              </View>
            </InfoSection>
          )}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {s.deleted_at ? (
              <Button
                outline
                icon={RotateCcw}
                label="Restore"
                onPress={() => act([item.id], "restore")}
              />
            ) : (
              <>
                {s.read_at ? (
                  <Button outline icon={Mail} label="Mark unread" onPress={() => act([item.id], "unread")} />
                ) : (
                  <Button outline icon={MailOpen} label="Mark read" onPress={() => act([item.id], "read")} />
                )}
                <Button
                  outline
                  icon={Star}
                  label={s.starred ? "Unstar" : "Star"}
                  onPress={() => act([item.id], s.starred ? "unstar" : "star")}
                />
                {s.archived ? (
                  <Button
                    outline
                    icon={InboxIcon}
                    label="Move to inbox"
                    onPress={() => act([item.id], "unarchive")}
                  />
                ) : (
                  <Button outline icon={Archive} label="Archive" onPress={() => leave("archive")} />
                )}
                <Button outline danger icon={Trash2} label="Delete" onPress={() => leave("delete")} />
              </>
            )}
            {reply && (
              <Button
                icon={Mail}
                label="Reply by email"
                onPress={() => void Linking.openURL(reply)}
              />
            )}
          </View>
        </TourSpot>

        <InfoSection title="Your note" icon={null}>
          <T muted size={13}>
            Only you can see it. Other admins have their own notes.
          </T>
          <Input
            value={noteText}
            onChangeText={(t) => {
              setNote(t);
              setNoteStatus("");
            }}
            placeholder="Add a private note"
            accessibilityLabel="Your private note on this message"
            multiline
            maxLength={2000}
            testID="inbox-note"
            style={{ borderRadius: 16, alignItems: "flex-start", paddingVertical: 8 }}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Button
              outline
              icon={StickyNote}
              label="Save note"
              disabled={note === null || noteText === (s.note ?? "")}
              onPress={async () => {
                try {
                  await saveNote(item.id, noteText);
                  setNote(null);
                  setNoteStatus("Note saved.");
                } catch (e) {
                  setNoteStatus((e as Error).message);
                }
              }}
            />
            {!!noteStatus && (
              <T muted size={13} accessibilityLiveRegion="polite">
                {noteStatus}
              </T>
            )}
          </View>
        </InfoSection>

        <InfoSection title="Pass it along" icon={null}>
          <T muted size={13}>
            Email, share or export this report. You choose who gets it.
          </T>
          <ShareActions items={[item]} />
        </InfoSection>
        <T muted size={12}>
          {sharedNote}
        </T>
      </InfoPage>
      <PhotoViewer
        key={viewer ?? "closed"}
        photos={photos}
        index={viewer}
        onClose={() => setViewer(null)}
      />
      <UndoToast />
    </View>
  );
}

/** Photos full screen: swipe (or use the arrows) between them. */
function PhotoViewer({
  photos,
  index,
  onClose,
}: {
  photos: string[];
  index: number | null;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  // Starts on the photo that was tapped (the viewer is keyed by it).
  const [page, setPage] = useState(index ?? 0);
  const [scroller, setScroller] = useState<React.ComponentRef<
    typeof ScrollView
  > | null>(null);
  useEffect(() => {
    if (index !== null) scroller?.scrollTo({ x: index * width, animated: false });
  }, [index, scroller, width]);
  const go = (to: number) => {
    const next = Math.max(0, Math.min(photos.length - 1, to));
    setPage(next);
    scroller?.scrollTo({ x: next * width, animated: true });
  };
  return (
    <Modal
      visible={index !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.94)" }}>
        <ScrollView
          ref={setScroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / width))
          }
          onScroll={(e) =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / width))
          }
          scrollEventThrottle={64}
        >
          {photos.map((url, i) => (
            <View
              key={url}
              style={{ width, height, alignItems: "center", justifyContent: "center" }}
            >
              <Image
                source={{ uri: url }}
                accessibilityLabel={`Photo ${i + 1} of ${photos.length}`}
                resizeMode="contain"
                style={{ width, height: height * 0.86 }}
              />
            </View>
          ))}
        </ScrollView>
        <View
          style={{
            position: "absolute",
            top: 16,
            left: 16,
            right: 16,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <T size={14} style={{ flex: 1, color: "#FFFFFF" }}>
            {photos.length ? `${page + 1} of ${photos.length}` : ""}
          </T>
          <ViewerButton icon={X} label="Close photos" onPress={onClose} />
        </View>
        {photos.length > 1 && (
          <View
            style={{
              position: "absolute",
              bottom: 24,
              left: 0,
              right: 0,
              flexDirection: "row",
              justifyContent: "center",
              gap: 24,
            }}
          >
            <ViewerButton
              icon={ChevronLeft}
              label="Previous photo"
              onPress={() => go(page - 1)}
            />
            <ViewerButton
              icon={ChevronRight}
              label="Next photo"
              onPress={() => go(page + 1)}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}

function ViewerButton({
  icon: Icon,
  label,
  onPress,
}: {
  icon: typeof X;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.16)",
      }}
    >
      <Icon size={22} color="#FFFFFF" />
    </Pressable>
  );
}
