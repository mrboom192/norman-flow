// The /landing header's QR button: only the QR code, large, black on white,
// in a centered pop-up over a dimmed page. One X closes it, as do a tap
// outside and Esc. Nothing navigates: the page stays as it was.
import { X } from "lucide-react-native";
import { useEffect } from "react";
import { Modal, Platform, Pressable, useWindowDimensions, View } from "react-native";
import { landingUrl } from "../config/qr";
import { QrCode } from "./QrCode";

/** The QR's size: 300 on phones, 360 on desktop, never wider than the screen. */
export function qrPopupSize(screenWidth: number, desktop: boolean) {
  return Math.max(160, Math.min(desktop ? 360 : 300, screenWidth - 72));
}

export function QrPopup({
  visible,
  onClose,
  desktop,
}: {
  visible: boolean;
  onClose: () => void;
  desktop: boolean;
}) {
  const { width } = useWindowDimensions();
  const size = qrPopupSize(width, desktop);
  // Esc closes it on the web.
  useEffect(() => {
    if (!visible || Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, onClose]);
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View
        style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }}
      >
        {/* The dimmed page: a tap outside the card closes it. A sibling of the
            card (not its parent), so no button sits inside another. */}
        <Pressable
          testID="landing-qr-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close QR code"
          onPress={onClose}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.6)",
          }}
        />
        <View
          testID="landing-qr-popup"
          accessibilityViewIsModal
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 20,
            padding: 20,
            paddingTop: 48,
          }}
        >
          <QrCode
            text={landingUrl}
            size={size}
            color="#000000"
            label="QR code for this page"
            testID="landing-qr-code"
          />
          <Pressable
            testID="landing-qr-close"
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            hitSlop={6}
            style={{
              position: "absolute",
              top: 4,
              right: 4,
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={22} color="#1A1A1A" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
