// Home's bottom section: "For you" (pinned roads and wards, then the last
// three road pages opened) and the "Rankings by ward" chips. Rows match the
// app's white cards with divider lines.
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Clock,
  EllipsisVertical,
  ListOrdered,
  MapPin,
  Pin,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import { type HomePin, maxPins, pinKey } from "../analysis/homePrefs";
import {
  clearRecent,
  movePinAt,
  openWardRankings,
  setForYouHidden,
  unpin,
} from "../services/homePins";
import { openRoad } from "../services/roadLinks";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { Sheet } from "./Sheet";
import { cardStyle, IconButton, nativeLabel, T } from "./ui";

/** Ward 1–8 chips under Home's number cards; each opens that ward's Combined list. */
export function WardShortcuts() {
  const c = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <T heading size={18} accessibilityRole="header">
        Rankings by ward
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((ward) => (
          <Pressable
            key={ward}
            accessibilityRole="button"
            accessibilityLabel={nativeLabel(`Ward ${ward} rankings`)}
            onPress={() => openWardRankings(ward)}
            style={({ pressed }) => ({
              minHeight: 44,
              // Four per row on phones (two rows), one row when there's room.
              flexGrow: 1,
              flexBasis: "22%",
              paddingHorizontal: 6,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: c.controlsBorder,
              backgroundColor: c.surface,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: c.wardStrokes[ward - 1],
                borderWidth: 1,
                borderColor: c.border,
              }}
            />
            <T size={13} numberOfLines={1} style={{ fontFamily: fonts.bold }}>
              Ward {ward}
            </T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

type Item = {
  key: string;
  icon: typeof Pin;
  title: string;
  detail?: string;
  onPress: () => void;
};

/**
 * "For you": pinned roads and wards, then recently viewed road pages. Not
 * shown when it's hidden (Settings) or when nothing is pinned or viewed.
 */
export function ForYou() {
  const c = useTheme();
  const pins = useFlow((s) => s.homePins);
  const recent = useFlow((s) => s.recentViews);
  const hidden = useFlow((s) => s.forYouHidden);
  // During a tour an empty For you still shows, so the tour can point at it.
  const touring = useFlow((s) => s.tour !== null);
  const segments = useFlow((s) => s.results?.segments);
  const [sheet, setSheet] = useState<"" | "menu" | "edit">("");
  const byId = useMemo(
    () => new Map((segments ?? []).map((s) => [s.id, s])),
    [segments],
  );
  const pinItem = (pin: HomePin): Item | null => {
    if (pin.type === "ward")
      return {
        key: pinKey(pin),
        icon: ListOrdered,
        title: `Ward ${pin.ward} rankings`,
        onPress: () => openWardRankings(pin.ward),
      };
    const s = byId.get(pin.id);
    return s
      ? {
          key: pinKey(pin),
          icon: MapPin,
          title: roadLabel(s),
          onPress: () => openRoad(s.id),
        }
      : null;
  };
  const pinned = pins.map(pinItem).filter((x): x is Item => x !== null);
  const viewed = recent
    .map((id) => byId.get(id))
    .filter((s) => s !== undefined)
    .map((s): Item => ({
      key: `recent:${s.id}`,
      icon: Clock,
      title: roadLabel(s),
      onPress: () => openRoad(s.id),
    }));
  const nothing = pinned.length === 0 && viewed.length === 0;
  if (nothing && touring && !hidden)
    return (
      <View testID="for-you" style={{ gap: 8 }}>
        <T heading size={20} accessibilityRole="header">
          For you
        </T>
        <View style={{ ...cardStyle(c), padding: 16 }}>
          <T muted size={14} style={{ lineHeight: 20 }}>
            Nothing pinned yet. Roads and wards you pin, and the last road
            pages you open, show here.
          </T>
        </View>
      </View>
    );
  // Hidden, or nothing to show: no section at all (no empty box).
  if (hidden || nothing) return null;

  return (
    <View testID="for-you" style={{ gap: 12 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <T heading size={20} accessibilityRole="header" style={{ flex: 1 }}>
          For you
        </T>
        <IconButton
          icon={EllipsisVertical}
          label="For you options"
          onPress={() => setSheet("menu")}
        />
      </View>
      {pinned.length > 0 && <Group title="Pinned" items={pinned} />}
      {viewed.length > 0 && <Group title="Recently viewed" items={viewed} />}

      <Sheet
        title="For you"
        visible={sheet === "menu"}
        onClose={() => setSheet("")}
      >
        <View style={{ ...cardStyle(c), overflow: "hidden" }}>
          {[
            {
              label: "Edit pins",
              disabled: pins.length === 0,
              onPress: () => setSheet("edit"),
            },
            {
              label: "Clear recently viewed",
              disabled: recent.length === 0,
              onPress: () => {
                clearRecent();
                setSheet("");
              },
            },
            {
              label: "Hide from Home",
              hint: "Bring it back in Menu → Settings.",
              onPress: () => {
                setForYouHidden(true);
                setSheet("");
              },
            },
          ].map((o, i) => (
            <Pressable
              key={o.label}
              accessibilityRole="button"
              disabled={o.disabled}
              onPress={o.onPress}
              style={({ pressed }) => ({
                minHeight: 52,
                paddingHorizontal: 16,
                paddingVertical: 10,
                justifyContent: "center",
                borderTopWidth: i ? 1 : 0,
                borderColor: c.divider,
                opacity: o.disabled ? 0.45 : pressed ? 0.6 : 1,
              })}
            >
              <T size={15} style={{ fontFamily: fonts.medium }}>
                {o.label}
              </T>
              {o.hint && (
                <T muted size={12}>
                  {o.hint}
                </T>
              )}
            </Pressable>
          ))}
        </View>
      </Sheet>

      <Sheet
        title="Edit pins"
        visible={sheet === "edit"}
        onClose={() => setSheet("")}
      >
        <T muted size={13}>
          Up to {maxPins} roads and wards. Move them or remove them.
        </T>
        {pins.length === 0 ? (
          <T muted size={13}>
            Nothing pinned. Use Pin to Home on a road page or a ward’s rankings.
          </T>
        ) : (
          <View style={{ ...cardStyle(c), overflow: "hidden" }}>
            {pins.map((pin, i) => {
              const item = pinItem(pin);
              const title = item?.title ?? "Road no longer in the data";
              return (
                <View
                  key={pinKey(pin)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    minHeight: 56,
                    paddingLeft: 16,
                    paddingRight: 4,
                    borderTopWidth: i ? 1 : 0,
                    borderColor: c.divider,
                  }}
                >
                  <T size={14} numberOfLines={2} style={{ flex: 1 }}>
                    {title}
                  </T>
                  <SmallButton
                    icon={ArrowUp}
                    label={`Move ${title} up`}
                    disabled={i === 0}
                    onPress={() => movePinAt(i, -1)}
                  />
                  <SmallButton
                    icon={ArrowDown}
                    label={`Move ${title} down`}
                    disabled={i === pins.length - 1}
                    onPress={() => movePinAt(i, 1)}
                  />
                  <SmallButton
                    icon={X}
                    label={`Remove ${title}`}
                    onPress={() => unpin(pin)}
                  />
                </View>
              );
            })}
          </View>
        )}
      </Sheet>
    </View>
  );
}

function Group({ title, items }: { title: string; items: Item[] }) {
  const c = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T muted size={13} style={{ fontFamily: fonts.bold }}>
        {title}
      </T>
      <View style={{ ...cardStyle(c), overflow: "hidden" }}>
        {items.map((item, i) => {
          const Icon = item.icon;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="link"
              accessibilityLabel={nativeLabel(item.title)}
              onPress={item.onPress}
              style={({ pressed }) => ({
                minHeight: 52,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderTopWidth: i ? 1 : 0,
                borderColor: c.divider,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Icon size={18} color={c.ink} />
              <T size={14} numberOfLines={2} style={{ flex: 1 }}>
                {item.title}
              </T>
              <ChevronRight size={18} color={c.muted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function SmallButton({
  icon: Icon,
  label,
  onPress,
  disabled,
}: {
  icon: typeof Pin;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
      })}
    >
      <Icon size={18} color={c.ink} />
    </Pressable>
  );
}
