import {
  AppWindow,
  Check,
  CircleCheck,
  Compass,
  Copy,
  Download,
  Ellipsis,
  EllipsisVertical,
  ExternalLink,
  Globe,
  House,
  type LucideIcon,
  Menu,
  MonitorDown,
  Plus,
  Share,
  Smartphone,
  SquarePlus,
  X,
} from "lucide-react-native";
import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Linking, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  type GuideIcon,
  type GuideImageId,
  type GuideStep,
  installBenefits,
  installGuide,
} from "../config/installGuides";
import {
  chromeIntentUrl,
  copyLink,
  useInstallState,
} from "../services/installPrompt";
import {
  describePlatform,
  type InstallGuideId,
  type InstallPlatform,
} from "../services/installPlatform";
import { useFlow } from "../store/useFlow";
import { useChats } from "../services/chatHistory";
import { fonts, useTheme } from "../theme";
import { useDesktopLayout } from "./desktopLayout";
import { Sheet } from "./Sheet";
import { tabBarHeight } from "./tabBar";
import { AppIcon, Button, Logo, T } from "./ui";

const icons: Record<GuideIcon, LucideIcon> = {
  share: Share,
  addSquare: SquarePlus,
  more: Ellipsis,
  moreVertical: EllipsisVertical,
  menu: Menu,
  installMonitor: MonitorDown,
  appWindow: AppWindow,
  check: Check,
  download: Download,
  compass: Compass,
  phone: Smartphone,
  copy: Copy,
  external: ExternalLink,
  plus: Plus,
  home: House,
  globe: Globe,
};

// "Show steps for another device" choices, for when detection guesses wrong.
const otherDevices: { label: string; guide: InstallGuideId }[] = [
  { label: "iPhone", guide: "ios-safari" },
  { label: "iPad", guide: "ipados-safari" },
  { label: "Android", guide: "android-chrome" },
  { label: "Chrome", guide: "desktop-chrome" },
  { label: "Edge", guide: "desktop-edge" },
  { label: "Mac Safari", guide: "mac-safari" },
];

/** Opens the install instructions (Menu's Install app and the banner). */
export const openInstall = () => useFlow.getState().set({ installOpen: true });

/**
 * The install instructions, tailored to the detected OS and browser. Renders
 * nothing in the installed app or in native builds.
 */
export function InstallSheet() {
  const c = useTheme();
  const open = useFlow((s) => s.installOpen);
  const install = useInstallState();
  const [override, setOverride] = useState<InstallGuideId>();
  const [status, setStatus] = useState("");
  const close = () => {
    useFlow.getState().set({ installOpen: false });
    setStatus("");
  };
  if (!install.platform || (!install.available && !install.justInstalled))
    return null;
  const platform: InstallPlatform = override
    ? { ...install.platform, guide: override, inApp: undefined }
    : install.platform;
  const guide = installGuide(platform, { picked: !!override });
  const androidInApp = !override && platform.inApp && platform.os === "android";

  async function nativeInstall() {
    const outcome = await install.prompt();
    if (outcome === "accepted") close();
    else if (outcome === "dismissed")
      setStatus("Install was cancelled. You can install any time from Menu.");
  }
  async function copy() {
    setStatus(
      (await copyLink())
        ? "Link copied. Paste it into your browser’s address bar."
        : "Couldn’t copy. Copy the address from your browser instead.",
    );
  }

  return (
    <Sheet title="Install Norman Flow" visible={open} onClose={close}>
      <View style={{ gap: 16, paddingBottom: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {/* The app icon, as it appears on the Add to Home Screen sheet. */}
          <AppIcon size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <T heading size={19}>
              Norman Flow
            </T>
            <T muted size={12}>
              {override
                ? "Showing steps you picked"
                : `Steps for ${describePlatform(install.platform)}`}
            </T>
          </View>
        </View>

        {install.justInstalled ? (
          <Callout icon={CircleCheck}>
            Installed. Open Norman Flow from your home screen, Dock or Start
            menu.
          </Callout>
        ) : (
          <>
            {install.canPrompt && !override && (
              <View style={{ gap: 8 }}>
                <Button
                  icon={Download}
                  label="Install app"
                  onPress={nativeInstall}
                />
                <T muted size={12} style={{ textAlign: "center" }}>
                  Your browser will ask you to confirm.
                </T>
              </View>
            )}
            {!guide.unsupported && (
              <View style={{ gap: 6 }}>
                {installBenefits.map((benefit) => (
                  <View key={benefit} style={{ flexDirection: "row", gap: 8 }}>
                    <Check size={16} color={c.primaryText} />
                    <T size={13} style={{ flex: 1 }}>
                      {benefit}
                    </T>
                  </View>
                ))}
              </View>
            )}
            <View style={{ gap: 4 }}>
              <T heading size={17}>
                {install.canPrompt && !override
                  ? "Or install it yourself"
                  : guide.title}
              </T>
              <T muted size={13}>
                {guide.intro}
              </T>
            </View>
            <View
              accessibilityRole="list"
              style={{
                backgroundColor: c.dataSurface,
                borderRadius: 20,
                paddingHorizontal: 14,
              }}
            >
              {guide.steps.map((step, index) => (
                <Step
                  key={step.text}
                  number={index + 1}
                  first={index === 0}
                  {...step}
                />
              ))}
            </View>
            {(guide.unsupported || androidInApp) && (
              <View style={{ gap: 10 }}>
                {androidInApp && (
                  <Button
                    icon={ExternalLink}
                    label="Open in Chrome"
                    onPress={() => Linking.openURL(chromeIntentUrl())}
                  />
                )}
                <Button outline icon={Copy} label="Copy link" onPress={copy} />
              </View>
            )}
            {!!guide.note && (
              <T muted size={12}>
                {guide.note}
              </T>
            )}
          </>
        )}
        {!!status && !install.justInstalled && (
          <T size={13} accessibilityLiveRegion="polite">
            {status}
          </T>
        )}

        {!install.justInstalled && (
          <View style={{ gap: 8 }}>
            <T muted size={12}>
              Installing on another device? Show the steps for:
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {otherDevices.map((d) => {
                const selected = override === d.guide;
                return (
                  <Pressable
                    key={d.guide}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setOverride(selected ? undefined : d.guide)}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 14,
                      justifyContent: "center",
                      borderRadius: 22,
                      borderWidth: 1,
                      borderColor: selected ? c.primaryOutline : c.border,
                      backgroundColor: selected ? c.primary : c.surface,
                    }}
                  >
                    <T
                      size={13}
                      style={{
                        fontFamily: fonts.medium,
                        color: selected ? c.onPrimary : c.ink,
                      }}
                    >
                      {d.label}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </Sheet>
  );
}

/** Step screenshots (iPhone Safari only). */
const guideImages: Record<GuideImageId, { source: number; ratio: number }> = {
  "more-button": {
    source: require("../../assets/images/install-more-button.png"),
    ratio: 1,
  },
  "add-sheet": {
    source: require("../../assets/images/install-add-sheet.png"),
    ratio: 880 / 644,
  },
};

function Step({
  number,
  first,
  icon,
  text,
  control,
  image,
}: GuideStep & {
  number: number;
  first: boolean;
}) {
  const c = useTheme();
  const Icon = icons[icon];
  const ControlIcon = control?.icon ? icons[control.icon] : undefined;
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Step ${number}. ${text}`}
      style={{
        flexDirection: "row",
        gap: 12,
        paddingVertical: 12,
        borderTopWidth: first ? 0 : 1,
        borderColor: c.divider,
      }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.primaryTint,
        }}
      >
        <T heading size={15} style={{ color: c.primaryDeep }}>
          {number}
        </T>
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Icon size={18} color={c.ink} strokeWidth={2} />
          <T size={14} style={{ flex: 1 }}>
            {text}
          </T>
        </View>
        {control && (
          // Drawn like the browser's own button, so it's easy to spot.
          <View
            style={{
              alignSelf: "flex-start",
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              minHeight: 32,
              paddingHorizontal: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
            }}
          >
            {ControlIcon && (
              <ControlIcon size={16} color={c.blue} strokeWidth={2} />
            )}
            <T size={13} style={{ fontFamily: fonts.bold, color: c.ink }}>
              {control.label}
            </T>
          </View>
        )}
        {image && (
          <View style={{ gap: 6 }}>
            {/* A sized box with the picture filling it: react-native-web
                would otherwise size the picture to its own pixel height. */}
            <View
              testID={`install-image-${image.id}`}
              style={{
                width: image.size === "button" ? 120 : "100%",
                aspectRatio: guideImages[image.id].ratio,
                borderRadius: image.size === "button" ? 16 : 14,
                borderWidth: 1,
                borderColor: c.border,
                overflow: "hidden",
              }}
            >
              <Image
                source={guideImages[image.id].source}
                accessibilityRole="image"
                accessibilityLabel={image.alt}
                alt={image.alt}
                resizeMode="cover"
                style={[
                  StyleSheet.absoluteFill,
                  { width: "100%", height: "100%" },
                ]}
              />
            </View>
            {!!image.caption && (
              <T muted size={12}>
                {image.caption}
              </T>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

function Callout({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: string;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        padding: 14,
        borderRadius: 16,
        backgroundColor: c.chipTint,
      }}
    >
      <Icon size={20} color={c.ink} />
      <T size={14} style={{ flex: 1 }}>
        {children}
      </T>
    </View>
  );
}

/**
 * A small reminder to install, shown in the browser only: on every visit, a
 * few seconds in, after Welcome and outside the tour. Closing it hides it
 * until the next visit.
 */
export function InstallBanner() {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const insets = useSafeAreaInsets();
  const install = useInstallState();
  const hydrated = useFlow((s) => s.hydrated),
    welcomeSeen = useFlow((s) => s.welcomeSeen),
    touring = useFlow((s) => s.tour !== null),
    sheetOpen = useFlow((s) => s.installOpen),
    // Typing in the Chatbot: the keyboard needs the space.
    typing = useChats((s) => s.typing),
    // On the Chatbot page the banner sits above the text box and the
    // suggested questions, never over them.
    chatInput = useChats((s) => s.inputHeight),
    pathname = usePathname(),
    onChat = pathname === "/chat";
  const lift = onChat ? chatInput : 0;
  const [delayed, setDelayed] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  const guide = install.platform?.guide;
  if (
    hidden ||
    !delayed ||
    !hydrated ||
    !welcomeSeen ||
    // The start screen first; the banner can come after it.
    pathname === "/start" ||
    touring ||
    sheetOpen ||
    typing ||
    !install.available ||
    // No way to install here: only Menu's Install app explains why.
    guide === "unsupported" ||
    guide === "ios-old-browser"
  )
    return null;

  // Closing it hides it for this visit only; it comes back on the next one.
  const dismiss = () => setHidden(true);
  const inApp = guide === "in-app";
  async function install_() {
    if (install.canPrompt) {
      const outcome = await install.prompt();
      if (outcome === "accepted") setHidden(true);
      else if (outcome === "dismissed") dismiss();
      else openInstall();
    } else openInstall();
  }

  return (
    <View
      accessibilityRole="alert"
      accessibilityLabel="Install Norman Flow"
      style={{
        position: "absolute",
        zIndex: 20,
        ...(desktop
          ? { right: 24, bottom: 24 + lift, width: 380 }
          : {
              left: 12,
              right: 12,
              bottom: tabBarHeight(insets.bottom) + 10 + lift,
            }),
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
        paddingRight: 6,
        borderRadius: 22,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.border,
        boxShadow: c.floatShadow,
      }}
    >
      <Logo size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {inApp ? "Open in your browser to install" : "Install Norman Flow"}
        </T>
        <T muted size={12}>
          {inApp
            ? "This in-app browser can’t install web apps."
            : "Opens full screen and works offline."}
        </T>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={inApp ? "How to open in a browser" : "Install"}
        onPress={install_}
        style={({ pressed }) => ({
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.primary,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <T size={14} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
          {inApp ? "How" : "Install"}
        </T>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Not now"
        onPress={dismiss}
        hitSlop={4}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <X size={20} color={c.muted} />
      </Pressable>
    </View>
  );
}

/** True when Menu should list Install app (a browser, not the installed app). */
export function useInstallAvailable() {
  return useInstallState().available;
}
