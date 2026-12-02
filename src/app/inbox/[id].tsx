// One feedback message (City admins only): the full text, sender (or
// "Guest"), date, road (linked to its page) or map pin, and photos that open
// full screen and swipe. Opening it marks it read. Actions: Mark unread,
// Archive (or Move to inbox) and Reply by email when the sender gave one,
// and Pass it along (Email, Share, Download PDF, Export CSV).
// Admins can't delete feedback or change anything but its status.
import { router, useLocalSearchParams } from "expo-router";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Inbox as InboxIcon,
  Mail,
  MailOpen,
  MapPin,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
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
import { AdminOnly } from "../../components/AdminOnly";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { ShareActions } from "../../components/ReportShare";
import { TourSpot } from "../../components/TourSpot";
import { Button, T } from "../../components/ui";
import {
  categoryLabel,
  type Feedback,
  type FeedbackStatus,
  getFeedback,
  loadErrorParts,
  longDate,
  photoUrls,
  replyLink,
  setFeedbackStatus,
  watchFeedback,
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
  const [item, setItem] = useState<Feedback | null | undefined>(undefined);
  const [photos, setPhotos] = useState<string[]>([]);
  const [viewer, setViewer] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState("");
  const [note, setNote] = useState("");

  // Reload when this report changes (the sender edited it): admins always
  // see the latest version.
  const [version, setVersion] = useState(0);
  useEffect(() => watchFeedback(() => setVersion((v) => v + 1)), []);
  useEffect(() => {
    let live = true;
    getFeedback(id)
      .then(async (f) => {
        if (!live) return;
        setItem(f);
        if (!f) return;
        // Opening a message marks it read.
        if (f.status === "new") {
          await setFeedbackStatus(f.id, "read").catch(() => {});
          if (live) setItem({ ...f, status: "read" });
          useFlow.setState((s) => ({
            inboxUnread: Math.max(0, s.inboxUnread - 1),
          }));
        }
        // The latest photos (an edit can add or remove them).
        const urls = f.photo_paths.length ? await photoUrls(f.photo_paths) : [];
        if (live) setPhotos(urls);
      })
      .catch((e: unknown) => {
        if (!live) return;
        const parts = loadErrorParts(e);
        setError(parts.message);
        setDetail(parts.detail);
      });
    return () => {
      live = false;
    };
  }, [id, version]);
  const road = useMemo(
    () => segments?.find((s) => s.id === item?.segment_key),
    [segments, item],
  );

  const setStatus = async (status: FeedbackStatus, done: string) => {
    if (!item) return;
    setError("");
    try {
      await setFeedbackStatus(item.id, status);
      setItem({ ...item, status });
      if (status === "new")
        useFlow.setState((s) => ({ inboxUnread: s.inboxUnread + 1 }));
      setNote(done);
      if (status === "archived") {
        if (router.canGoBack()) router.back();
        else router.replace("/inbox");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (item === undefined && !error)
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

  const reply = replyLink(item);
  return (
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
            {item.status === "archived" ? " · Archived" : ""}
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
          {item.status !== "new" && item.status !== "archived" && (
            <Button
              outline
              icon={Mail}
              label="Mark unread"
              onPress={() => setStatus("new", "Marked unread.")}
            />
          )}
          {item.status === "archived" ? (
            <Button
              outline
              icon={InboxIcon}
              label="Move to inbox"
              onPress={() => setStatus("read", "Moved back to the inbox.")}
            />
          ) : (
            <Button
              outline
              icon={Archive}
              label="Archive"
              onPress={() => setStatus("archived", "Archived.")}
            />
          )}
          {item.status === "new" && (
            <Button
              outline
              icon={MailOpen}
              label="Mark read"
              onPress={() => setStatus("read", "Marked read.")}
            />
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
      <InfoSection title="Pass it along" icon={null}>
        <T muted size={13}>
          Email, share or export this report. You choose who gets it.
        </T>
        <ShareActions items={[item]} />
      </InfoSection>
      {!!note && (
        <T muted size={13} accessibilityLiveRegion="polite">
          {note}
        </T>
      )}
      {!!error && (
        <T size={14} style={{ color: c.dangerText }}>
          {error}
        </T>
      )}
      <PhotoViewer
        key={viewer ?? "closed"}
        photos={photos}
        index={viewer}
        onClose={() => setViewer(null)}
      />
    </InfoPage>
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
