import { router } from "expo-router";
import {
  ArrowLeft,
  Car,
  type LucideIcon,
  MapPin,
  Route,
  X,
} from "lucide-react-native";
import { type ReactNode, useRef } from "react";
import { type ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { FocusFade } from "./motion";
import { TourScrollContext } from "./tourTargets";
import { FullSection, HeaderBand, IconButton, Row, Screen, T } from "./ui";

/** Layout for the "About this analysis" pages: title, close button, scrolling content. */
export function InfoPage({
  title,
  intro,
  children,
  scrollRef,
  onScroll,
  back = false,
  headerExtra,
}: {
  title: string;
  /** A Back button on the left instead of the Close button on the right. */
  back?: boolean;
  /** Controls under the title, inside the header (e.g. a ward picker). */
  headerExtra?: ReactNode;
  intro?: string;
  children: ReactNode;
  /** For pages that scroll to a spot (the Glossary's A–Z bar). */
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  onScroll?: (y: number) => void;
}) {
  const c = useTheme();
  const ownScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // Pages that don't pass a scroll ref still let the tours scroll to a spot.
  const scroll =
    scrollRef && typeof scrollRef === "object" ? scrollRef : ownScroll;
  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/");
  return (
    <TourScrollContext.Provider value={scroll}>
      <SafeAreaView
        // No top edge: the header band pads its navy with the safe-area inset
        // and scrolls away with the page.
        edges={["left", "right"]}
        style={{ flex: 1, backgroundColor: c.background }}
      >
        <Screen style={{ gap: 24 }} scrollRef={scroll} onScroll={onScroll}>
          <HeaderBand>
            {/* Back or Close and the title share one row, centered on the
                button; the intro runs below at full width. */}
            <Row style={{ alignItems: "center", gap: 12 }}>
              {back && (
                <IconButton icon={ArrowLeft} label="Back" onPress={close} />
              )}
              <T heading size={27} style={{ flex: 1 }}>
                {title}
              </T>
              {!back && <IconButton icon={X} label="Close" onPress={close} />}
            </Row>
            {intro && (
              <T muted size={14} style={{ lineHeight: 21, marginTop: 8 }}>
                {intro}
              </T>
            )}
            {headerExtra}
          </HeaderBand>
          <FocusFade style={{ gap: 24 }}>{children}</FocusFade>
        </Screen>
      </SafeAreaView>
    </TourScrollContext.Provider>
  );
}

/**
 * The outline icon shown beside a section title, picked from its words:
 * a car for traffic, a road for segments, a pin for crashes.
 */
export function sectionIcon(title: string): LucideIcon | undefined {
  if (/crash|collision/i.test(title)) return MapPin;
  if (/traffic|count|volume|v\/c|capacity/i.test(title)) return Car;
  if (/segment|road|corridor/i.test(title)) return Route;
  return undefined;
}

function TitleIcon({ icon: Icon }: { icon: LucideIcon }) {
  const c = useTheme();
  return <Icon size={18} strokeWidth={2} color={c.primaryText} />;
}

export function InfoSection({
  title,
  children,
  note,
  icon,
}: {
  title: string;
  children: ReactNode;
  note?: string;
  /** Overrides the icon picked from the title; `null` shows none. */
  icon?: LucideIcon | null;
}) {
  // Presenting mode hides helper notes.
  const presenting = useFlow((st) => st.presenting);
  const picked = icon === null ? undefined : (icon ?? sectionIcon(title));
  // A full-width white section with straight dividers, not a separate box.
  return (
    <FullSection style={{ gap: 14 }}>
      <Row style={{ justifyContent: "flex-start", gap: 8 }}>
        {picked && <TitleIcon icon={picked} />}
        <T heading size={19} style={{ flexShrink: 1 }}>
          {title}
        </T>
      </Row>
      {children}
      {!!note && !presenting && (
        <T muted size={12} style={{ lineHeight: 19 }}>
          {note}
        </T>
      )}
    </FullSection>
  );
}

export function Paragraph({ children }: { children: ReactNode }) {
  return (
    <T size={14} style={{ lineHeight: 23 }}>
      {children}
    </T>
  );
}

/** A grouped list of label / value rows on the data surface. */
export function NumberList({
  rows,
}: {
  rows: { label: string; value: string; strong?: boolean }[];
}) {
  const c = useTheme();
  return (
    <View
      style={{
        backgroundColor: c.dataSurface,
        borderRadius: 20,
        paddingHorizontal: 16,
      }}
    >
      {rows.map((r, i) => (
        <Row
          key={r.label}
          style={{
            minHeight: 46,
            gap: 12,
            paddingVertical: 8,
            borderTopWidth: i ? 1 : 0,
            borderColor: c.divider,
          }}
        >
          <T
            muted={!r.strong}
            size={13}
            style={{ flex: 1, fontFamily: r.strong ? fonts.bold : undefined }}
          >
            {r.label}
          </T>
          <T size={13} style={{ fontFamily: fonts.bold }}>
            {r.value}
          </T>
        </Row>
      ))}
    </View>
  );
}

/** A titled card with a short body, used for strengths, gaps and lessons. */
export function PointCard({
  title,
  body,
  tone = "neutral",
  index,
}: {
  title: string;
  body: string;
  tone?: "neutral" | "good" | "gap";
  index?: number;
}) {
  const c = useTheme();
  const accent =
    tone === "good" ? c.mapBlue : tone === "gap" ? c.orange : c.primaryText;
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 12,
        padding: 16,
        borderRadius: 20,
        backgroundColor: c.dataSurface,
      }}
    >
      <View
        style={{
          width: index === undefined ? 6 : 30,
          height: index === undefined ? undefined : 30,
          alignSelf: index === undefined ? "stretch" : "flex-start",
          borderRadius: index === undefined ? 3 : 10,
          backgroundColor: index === undefined ? accent : c.primary,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {index !== undefined && (
          <T size={14} style={{ color: c.onPrimary, fontFamily: fonts.bold }}>
            {index}
          </T>
        )}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <T size={15} style={{ fontFamily: fonts.bold }}>
          {title}
        </T>
        {!!body && (
          <T size={14} style={{ lineHeight: 20 }}>
            {body}
          </T>
        )}
      </View>
    </View>
  );
}

/** A horizontal bar for simple counts (years, wards, shares). */
export function CountBar({
  label,
  value,
  max,
  display,
  color,
  stackedLabel = false,
}: {
  label: string;
  value: number;
  max: number;
  display?: string;
  color?: string;
  stackedLabel?: boolean;
}) {
  const c = useTheme();
  const count = display ?? value.toLocaleString("en-US");
  const bar = (
    <View
      style={{
        flex: stackedLabel ? undefined : 1,
        height: 14,
        borderRadius: 7,
        backgroundColor: c.dataSurface,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${max && value ? Math.max(1, (value / max) * 100) : 0}%`,
          height: "100%",
          borderRadius: 7,
          backgroundColor: color ?? c.mapBlue,
        }}
      />
    </View>
  );
  if (stackedLabel) {
    return (
      <View
        accessible
        accessibilityLabel={`${label}: ${count}`}
        style={{ gap: 4 }}
      >
        <Row style={{ gap: 12 }}>
          <T size={13} style={{ flex: 1 }}>
            {label}
          </T>
          <T size={13} style={{ fontFamily: fonts.bold }}>
            {count}
          </T>
        </Row>
        {bar}
      </View>
    );
  }
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
      accessible
      accessibilityLabel={`${label}: ${count}`}
    >
      <T size={13} style={{ width: 64 }}>
        {label}
      </T>
      {bar}
      <T
        size={13}
        style={{ width: 64, textAlign: "right", fontFamily: fonts.bold }}
      >
        {count}
      </T>
    </View>
  );
}
