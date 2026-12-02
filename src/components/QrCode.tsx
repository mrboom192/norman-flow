// A QR code drawn in the app from its text (the `qrcode` package), so it
// always matches the link: medium error correction, navy modules on white,
// and a white quiet zone of 4 modules, in light and dark mode alike.
import { router } from "expo-router";
import QRCode from "qrcode";
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { landingUrl, landingUrlText, qrPrompt } from "../config/qr";
import { fonts, useTheme } from "../theme";
import { linggo } from "../theme/palette";
import { T } from "./ui";

export const quietZone = 4;

/** The dark modules as one SVG path, in module units (quiet zone included). */
export function qrPath(text: string) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = modules.size;
  let d = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (modules.get(y, x)) d += `M${x + quietZone} ${y + quietZone}h1v1h-1z`;
  return { d, size: n + quietZone * 2, modules: n };
}

export function QrCode({
  text,
  size,
  label,
  testID,
  color = linggo.navy,
}: {
  text: string;
  size: number;
  label: string;
  testID?: string;
  /** The modules' color (navy; the /landing pop-up uses black). */
  color?: string;
}) {
  const { d, size: units } = useMemo(() => qrPath(text), [text]);
  return (
    <Svg
      testID={testID}
      width={size}
      height={size}
      viewBox={`0 0 ${units} ${units}`}
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <Rect x={0} y={0} width={units} height={units} fill="#FFFFFF" />
      <Path d={d} fill={color} />
    </Svg>
  );
}

/**
 * The landing page QR with its prompt, the link written out and a small
 * "Open landing page →" button (the /qr page and the pop-up on /landing).
 */
export function LandingQr({
  size,
  titleSize = 24,
  linkSize = 18,
  onOpen,
}: {
  size: number;
  titleSize?: number;
  linkSize?: number;
  /** Instead of opening /landing (the pop-up on /landing just closes). */
  onOpen?: () => void;
}) {
  const c = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 16 }}>
      <T heading size={titleSize} style={{ textAlign: "center" }}>
        {qrPrompt}
      </T>
      <View style={{ borderRadius: 12, overflow: "hidden" }}>
        <QrCode
          text={landingUrl}
          size={size}
          label={`QR code for ${landingUrlText}`}
          testID="qr-code"
        />
      </View>
      <T size={linkSize} style={{ fontFamily: fonts.bold, textAlign: "center" }} selectable>
        {landingUrlText}
      </T>
      <Pressable
        testID="qr-open-landing"
        accessibilityRole="link"
        {...({ href: "/landing" } as object)}
        onPress={(e) => {
          (e as unknown as { preventDefault?: () => void }).preventDefault?.();
          if (onOpen) onOpen();
          else router.push("/landing");
        }}
        style={({ pressed }) => ({
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          justifyContent: "center",
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <T size={14} style={{ color: c.primaryText, fontFamily: fonts.bold }}>
          Open landing page →
        </T>
      </Pressable>
    </View>
  );
}
