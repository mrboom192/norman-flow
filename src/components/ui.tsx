import { dismissKeyboard, keepInputFocus } from "../services/keyboard";
import { LucideIcon, Search } from "lucide-react-native";
import React, { useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { safeTop } from "./safeTop";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  SwitchProps,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { PegasusMark } from "./Pegasus";
import { desktopContentWidth, useDesktopLayout } from "./desktopLayout";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { toggleThumb, withAlpha } from "../theme/palette";
import {
  inputFontSize,
  letterSpacingFor,
  lineHeightFor,
  resolveFontFamily,
  useVision,
} from "../theme/vision";
/**
 * Label in Name (WCAG 2.5.3) on the web: a button made of several pieces of
 * text gets its accessible name from that visible text, so the name always
 * contains what's on screen. Phone apps keep the explicit label (screen
 * readers there don't read nested text the same way).
 */
export const nativeLabel = (label: string | undefined) =>
  Platform.OS === "web" ? undefined : label;

/**
 * Words screen readers hear but sighted users don't see ("Rank", "Opens
 * details"), on the web only, where the name comes from the visible text.
 */
export function WebOnlyText({ children }: { children: string }) {
  if (Platform.OS !== "web") return null;
  return (
    <Text
      style={{
        position: "absolute",
        width: 1,
        height: 1,
        overflow: "hidden",
        opacity: 0,
      }}
    >
      {children}
    </Text>
  );
}

/** True inside a navy header band: text there turns white. */
export const OnHeader = React.createContext(false);

export function T({
  children,
  muted = false,
  heading = false,
  size = 15,
  style,
  fixedFont = false,
  ...props
}: {
  children: React.ReactNode;
  muted?: boolean;
  heading?: boolean;
  size?: number;
  /** Keep the given font family (still scaled); for font samples. */
  fixedFont?: boolean;
  style?: TextStyle;
} & React.ComponentProps<typeof Text>) {
  const c = useTheme();
  const onHeader = React.useContext(OnHeader);
  const vision = useVision();
  const flat: TextStyle =
    StyleSheet.flatten([
      {
        fontFamily: heading ? fonts.heading : fonts.body,
        fontSize: size,
        color: onHeader
          ? muted
            ? c.onHeaderMuted
            : c.onHeader
          : muted
            ? c.muted
            : c.ink,
      } as TextStyle,
      style,
    ]) ?? {};
  // Menu → Settings: text size scales every size and line height; the
  // chosen font and Bold text swap the family. The app applies the phone's
  // text size itself (see VisionProvider), so the OS doesn't scale it again.
  const fontSize = (flat.fontSize ?? size) * vision.scale;
  const lineHeight =
    flat.lineHeight == null ? undefined : flat.lineHeight * vision.scale;
  const styled: TextStyle = {
    // Tabular numbers everywhere, so digits line up in lists and tables.
    fontVariant: ["tabular-nums"],
    ...flat,
    fontSize,
    lineHeight: lineHeightFor(vision.font, fontSize, lineHeight),
    letterSpacing: letterSpacingFor(vision.font, fontSize, flat.letterSpacing),
    fontFamily: fixedFont
      ? flat.fontFamily
      : resolveFontFamily(flat.fontFamily, vision.font, vision.bold),
  };
  return (
    <Text allowFontScaling={false} {...props} style={styled}>
      {children}
    </Text>
  );
}
/**
 * Phones: a screen's title row drawn as the app header, in the header color
 * with a 4px strip under it, bleeding to the screen edges. Desktop keeps the
 * row plain (the top navigation bar is the header there). Layout is unchanged.
 */
export function HeaderBand({
  children,
  // Matches the screen's side and top padding (16), so the band reaches the
  // edges and the top without being pulled past them (and clipped).
  bleed = 16,
  top = bleed,
  style,
}: {
  children: React.ReactNode;
  /** Side padding to extend over (0 when the row is already full width). */
  bleed?: number;
  /** Top padding to extend over. */
  top?: number;
  style?: ViewStyle;
}) {
  const c = useTheme();
  const desktop = useDesktopLayout();
  // The navy reaches up behind the phone's status bar as part of the band,
  // so it scrolls away with the page (nothing is pinned at the top).
  const insets = useContext(SafeAreaInsetsContext);
  if (desktop) return <>{children}</>;
  return (
    <OnHeader.Provider value>
      <View
        // Focus outlines inside the band follow its text (light or dark).
        // react-native-web renders dataSet as data-* attributes.
        {...({
          dataSet: { header: c.onHeader === c.white ? "dark" : "light" },
        } as object)}
        style={[
          {
            backgroundColor: c.header,
            marginHorizontal: -bleed,
            marginTop: -top,
            paddingHorizontal: bleed,
            paddingTop: top,
            paddingBottom: 18,
            borderBottomWidth: c.headerStripWidth,
            borderColor: c.headerStrip,
          },
          style,
        ]}
      >
        <View style={{ height: safeTop(insets?.top ?? 0) }} />
        {children}
      </View>
    </OnHeader.Provider>
  );
}

export function Screen({
  children,
  style,
  scrollRef,
  wide = false,
  backgroundColor,
  onScroll,
  topBand = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
  wide?: boolean;
  backgroundColor?: string;
  onScroll?: (y: number) => void;
  /**
   * For screens without a header band: the navy safe-area padding (behind
   * the phone's status bar) as the first thing in the scrolling content, so
   * it scrolls away too.
   */
  topBand?: boolean;
}) {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const insets = useContext(SafeAreaInsetsContext);
  const content = [
    { padding: 16, gap: 16, paddingBottom: 32 },
    desktop && {
      width: "100%" as const,
      maxWidth: wide ? desktopContentWidth : 760,
      alignSelf: "center" as const,
      padding: 28,
      paddingBottom: 36,
    },
    style,
  ];
  // The side padding, for FullSection to bleed to the screen edges.
  const flat = StyleSheet.flatten(content.filter(Boolean) as ViewStyle[]);
  const inset = Number(flat?.paddingHorizontal ?? flat?.padding ?? 16) || 0;
  // Nothing is drawn over the scroll area: no pinned headers or bars.
  return (
    <ScreenInset.Provider value={inset}>
      <View
        style={{ flex: 1, backgroundColor: backgroundColor ?? c.background }}
      >
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          onScroll={
            onScroll && ((e) => onScroll(e.nativeEvent.contentOffset.y))
          }
          scrollEventThrottle={16}
          contentContainerStyle={topBand ? undefined : content}
        >
          {topBand ? (
            <>
              <View
                testID="safe-top-band"
                style={{
                  height: safeTop(insets?.top ?? 0),
                  backgroundColor: c.header,
                }}
              />
              <View style={content}>{children}</View>
            </>
          ) : (
            children
          )}
        </ScrollView>
      </View>
    </ScreenInset.Provider>
  );
}
/**
 * The side padding of the screen a view is on, so a FullSection can reach
 * the screen edges. Screen provides it; 0 inside layouts that place sections
 * side by side (desktop columns).
 */
export const ScreenInset = React.createContext(16);

/**
 * A full-width white section: edge to edge across the screen, with straight
 * full-width divider lines above and below and roomy padding. Used instead
 * of separate rounded boxes on every screen; small things inside (chips,
 * pills, buttons, stat tiles) stay rounded.
 */
export function FullSection({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  const c = useTheme();
  const inset = useContext(ScreenInset);
  const desktop = useDesktopLayout();
  return (
    <View
      testID={testID}
      style={[
        desktop
          ? // Desktop: a rounded white box inside the content margins, with
            // a soft border and shadow so it stands out from the page.
            {
              paddingHorizontal: 24,
              paddingVertical: 24,
              gap: 16,
              backgroundColor: c.surface,
              borderRadius: boxRadius,
              borderWidth: 1,
              borderColor: c.divider,
              boxShadow: c.cardShadow,
            }
          : {
              marginHorizontal: -inset,
              paddingHorizontal: Math.max(inset, 16),
              paddingVertical: 24,
              gap: 16,
              backgroundColor: c.surface,
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: c.divider,
            },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** The corner radius of every white box on desktop (and of cards). */
export const boxRadius = 20;

/** White card look: 20px corners and a soft shadow (no hard border). */
export function cardStyle(c: {
  surface: string;
  cardShadow: string;
  cardBorder?: string;
}) {
  return {
    backgroundColor: c.surface,
    borderRadius: boxRadius,
    boxShadow: c.cardShadow,
    // A page's own look (/landing) can give cards a thin edge.
    ...(c.cardBorder ? { borderWidth: 1, borderColor: c.cardBorder } : {}),
  } satisfies ViewStyle;
}
export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const c = useTheme();
  return (
    <View style={[cardStyle(c), { padding: 16, gap: 14 }, style]}>
      {children}
    </View>
  );
}
/** A list icon in a small rounded lavender square, like an app tile. */
export function IconTile({
  icon: Icon,
  size = 38,
  color,
  backgroundColor,
}: {
  icon: LucideIcon | React.ComponentType<{ size?: number; color?: string }>;
  size?: number;
  color?: string;
  backgroundColor?: string;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: backgroundColor ?? c.tileTint,
      }}
    >
      <Icon size={Math.round(size * 0.5)} color={color ?? c.onTileTint} />
    </View>
  );
}
export function Row({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Button({
  label,
  onPress,
  outline = false,
  danger = false,
  accent = false,
  solid = false,
  icon: Icon,
  style,
  disabled = false,
}: {
  /** The screen's one main action: solid dark app color, white bold text. */
  solid?: boolean;
  label: string;
  onPress: () => void;
  outline?: boolean;
  /** Red, for actions that delete or reset data (with outline: red outline and text). */
  danger?: boolean;
  /**
   * Sign in: shaped like Sign out (a clear 1.5px border, bold label and
   * icon) but on the card fill, in the app's main color (`primaryText`).
   */
  accent?: boolean;
  icon?: LucideIcon;
  style?: ViewStyle;
  disabled?: boolean;
}) {
  const c = useTheme();
  // One tap acts, even while the keyboard is open; a tap while an earlier
  // press is still saving (its promise hasn't settled) does nothing, so a
  // quick double tap can't submit twice.
  const busyRef = React.useRef(false);
  const press = () => {
    if (busyRef.current) return;
    const result = onPress() as unknown;
    // Then close the keyboard so the result is visible.
    dismissKeyboard();
    if (result && typeof (result as Promise<unknown>).finally === "function") {
      busyRef.current = true;
      void (result as Promise<unknown>)
        .catch(() => undefined)
        .finally(() => {
          busyRef.current = false;
        });
    }
  };
  const textColor = solid
    ? c.onSolidButton
    : accent
    ? c.primaryText
    : outline
    ? danger
      ? c.dangerText
      : (c.outlineText ?? c.ink)
    : danger
      ? c.onDanger
      : c.onPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      {...keepInputFocus}
      onPress={press}
      style={({ pressed }) => [
        {
          minHeight: 46,
          // Never wider than its row: a long label ("Compare with …") wraps.
          maxWidth: "100%",
          borderRadius: 999,
          paddingHorizontal: 16,
          // Room for a label that wraps at large text sizes.
          paddingVertical: 10,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 8,
          backgroundColor: solid
            ? c.solidButton
            : accent
            ? c.surface
            : outline
            ? (c.outlineFill ?? "transparent")
            : danger
              ? c.danger
              : pressed && c.primaryPressed
                ? c.primaryPressed
                : c.primary,
          borderWidth: accent ? 1.5 : 1,
          borderColor: solid
            ? c.solidButton
            : accent
            ? c.primaryText
            : outline
            ? danger
              ? c.dangerText
              : (c.outlineBorder ?? c.border)
            : "transparent",
          opacity: disabled
            ? 0.45
            : pressed
              ? c.primaryPressed && !outline && !accent && !danger
                ? 1
                : 0.75
              : 1,
        },
        style,
      ]}
    >
      {Icon && (
        <Icon size={17} color={textColor} strokeWidth={accent ? 2.25 : 2} />
      )}
      <T
        size={solid ? 16 : 14}
        style={{
          fontFamily: fonts.bold,
          color: textColor,
          textAlign: "center",
          flexShrink: 1,
        }}
      >
        {label}
      </T>
    </Pressable>
  );
}
/** The light red tint behind Sign out: `dangerText` at 10%. */
export const signOutTint = (dangerText: string) => withAlpha(dangerText, 0.1);

/**
 * Sign out: full width, 52px, bold, red text and icon with a 1.5px red
 * border on a light red tint, so it's easy to find. Delete account
 * (`solid`) is the same shape with a solid red fill and white text, so it
 * stands out the most. Both keep their confirm dialogs (callers pass `ask`).
 */
export function CriticalButton({
  label,
  icon: Icon,
  onPress,
  solid = false,
  disabled = false,
  style,
}: {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  solid?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const c = useTheme();
  const color = solid ? c.onDanger : c.dangerText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignSelf: "stretch",
          minHeight: 52,
          borderRadius: 999,
          paddingHorizontal: 20,
          paddingVertical: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          borderWidth: 1.5,
          // The bright red edge keeps the solid button outlined on dark pages.
          borderColor: c.dangerText,
          backgroundColor: solid ? c.danger : signOutTint(c.dangerText),
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {Icon && <Icon size={19} color={color} strokeWidth={2.25} />}
      <T
        size={16}
        style={{
          fontFamily: fonts.bold,
          color,
          textAlign: "center",
          flexShrink: 1,
        }}
      >
        {label}
      </T>
    </Pressable>
  );
}
export function IconButton({
  icon: Icon,
  label,
  onPress,
  style,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  style?: ViewStyle;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        {
          height: 46,
          width: 46,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 24,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: pressed ? c.primaryTint : c.surface,
        },
        style,
      ]}
    >
      <Icon size={20} color={c.ink} strokeWidth={2} />
    </Pressable>
  );
}
export function Input({
  search = false,
  trailing,
  style,
  ...props
}: TextInputProps & {
  search?: boolean;
  /** A control at the end of the field, such as a show-password button. */
  trailing?: React.ReactNode;
}) {
  const c = useTheme();
  const vision = useVision();
  const [focused, setFocused] = React.useState(false);
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          borderRadius: 999,
          // Focus shows on the pill: a thicker, darker edge (no inner outline).
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? c.inputBorderFocused : c.inputBorder,
          backgroundColor: c.surface,
          paddingHorizontal: focused ? 15 : 16,
          minHeight: 50,
        },
        style as ViewStyle,
      ]}
    >
      {search && <Search size={18} color={c.muted} />}
      <TextInput
        allowFontScaling={false}
        {...props}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        accessibilityLabel={props.accessibilityLabel ?? props.placeholder}
        placeholderTextColor={c.muted}
        style={
          {
            fontFamily: resolveFontFamily(fonts.body, vision.font, vision.bold),
            color: c.ink,
            // 16 or more at every text size, so iPhones don't zoom on focus.
            fontSize: inputFontSize(vision.scale),
            flex: 1,
            minWidth: 0,
            paddingVertical: 12,
            outlineWidth: 0,
          } as TextStyle
        }
      />
      {trailing}
    </View>
  );
}
export function Chip({
  label,
  onPress,
  active = false,
  blue = false,
}: {
  label: string;
  onPress?: () => void;
  active?: boolean;
  blue?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={{
        minHeight: onPress ? 44 : 25,
        justifyContent: "center",
        paddingHorizontal: 11,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: blue ? 0 : 1,
        borderColor: c.border,
        backgroundColor: active ? c.primary : blue ? c.blueTint : c.surface,
      }}
    >
      <T
        size={12}
        style={{
          color: active ? c.onPrimary : c.muted,
          fontFamily: fonts.medium,
        }}
      >
        {label}
      </T>
    </Pressable>
  );
}
export function WardPicker({
  all = false,
  onSelectWard,
}: {
  all?: boolean;
  onSelectWard?: () => void;
} = {}) {
  const c = useTheme(),
    ward = useFlow((s) => s.ward),
    set = useFlow((s) => s.set);
  return (
    <View
      style={{ flexDirection: "row", justifyContent: "space-between", gap: 5 }}
    >
      {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => (
        <Pressable
          key={n}
          accessibilityRole="button"
          accessibilityLabel={`Ward ${n}`}
          accessibilityState={{ selected: !all && ward === n }}
          onPress={() => {
            set({ ward: n });
            onSelectWard?.();
          }}
          style={{
            flex: 1,
            minHeight: 44,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: !all && ward === n ? "transparent" : c.border,
            backgroundColor: !all && ward === n ? c.primary : c.surface,
          }}
        >
          <T
            heading
            size={19}
            style={{ color: !all && ward === n ? c.onPrimary : c.ink }}
          >
            {n}
          </T>
        </Pressable>
      ))}
    </View>
  );
}
export function Empty({
  title = "Ready when your data is",
  body = "Add the City’s files to calculate road segment rankings.",
  action,
}: {
  title?: string;
  body?: string;
  action?: () => void;
}) {
  return (
    <View style={{ paddingVertical: 26, alignItems: "center", gap: 10 }}>
      <PegasusMark size={72} />
      <T heading size={19} style={{ textAlign: "center" }}>
        {title}
      </T>
      <T muted size={13} style={{ textAlign: "center", maxWidth: 290 }}>
        {body}
      </T>
      {action && <Button label="Add data files" onPress={action} outline />}
    </View>
  );
}
/** App mark: the full-colour pegasus. */
export function Logo({ size = 40 }: { size?: number }) {
  return <PegasusMark size={size} />;
}
const appIconSmall = require("../../assets/images/app-icon-small.png");
/** The app icon (pegasus on pink-lavender), rounded like a home-screen icon. */
export function AppIcon({ size = 44 }: { size?: number }) {
  return (
    <Image
      testID="app-icon"
      source={appIconSmall}
      accessibilityIgnoresInvertColors
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.23),
      }}
    />
  );
}
/** Switch with a visible off-state track so it lines up with row edges on every platform. */
export function Toggle(props: SwitchProps) {
  const c = useTheme();
  return (
    <Switch
      trackColor={{ false: c.border, true: c.primary }}
      thumbColor={props.value ? toggleThumb(c.primary) : c.white}
      ios_backgroundColor={c.border}
      // react-native-web colors the "on" knob separately (teal by default).
      {...({ activeThumbColor: toggleThumb(c.primary) } as object)}
      {...props}
    />
  );
}
export function FileBadge({ label }: { label: string }) {
  const c = useTheme();
  return (
    <View
      style={{
        width: 44,
        height: 40,
        borderRadius: 11,
        paddingHorizontal: 3,
        backgroundColor: c.primaryTint,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <T
        size={label.length > 4 ? 8 : 10}
        style={{
          fontFamily: fonts.bold,
          color: c.primaryDeep,
          letterSpacing: label.length > 4 ? -0.3 : 0,
        }}
      >
        {label}
      </T>
    </View>
  );
}
