import { restoreFocus } from "../services/focusRing";
import { type ReactNode, useEffect, useRef } from "react";
import { Modal, Platform, Pressable, View, type ViewStyle } from "react-native";
import { fonts, useTheme } from "../theme";
import { useReducedMotion } from "./motion";
import { topLayerPortal } from "./topLayerPortal";
import { OnHeader, T } from "./ui";

export type DialogAction = {
  label: string;
  onPress: () => void;
  /** "cancel" is the default, safe choice; "destructive" is red. */
  tone?: "cancel" | "default" | "destructive";
  /** Shown but not pressable (e.g. until a confirmation word is typed). */
  disabled?: boolean;
};

/**
 * A centered confirmation dialog that works on iOS, Android and web (React
 * Native's Alert can't show three buttons on web).
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  actions,
  onDismiss,
  children,
}: {
  visible: boolean;
  title: string;
  body: string;
  actions: DialogAction[];
  /** Extra content between the text and the buttons (a summary, an input). */
  children?: ReactNode;
  /** Back button, Escape or tapping outside: the same as Cancel. */
  onDismiss: () => void;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  // Web keyboard support: focus moves into the dialog, Tab stays inside it,
  // Escape closes it, and focus returns to the control that opened it.
  useEffect(() => {
    if (!visible || Platform.OS !== "web" || typeof document === "undefined")
      return;
    const opener = document.activeElement as HTMLElement | null;
    const root = card.current as unknown as HTMLElement | null;
    const focusables = () =>
      Array.from(
        root?.querySelectorAll<HTMLElement>(
          '[role="button"], button, a[href], input, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => !el.hasAttribute("disabled"));
    // Cancel (the safe choice) gets focus first, so Enter never confirms.
    const first = setTimeout(
      () =>
        (
          root?.querySelector<HTMLElement>('[data-dialog-default="cancel"]') ??
          focusables()[0]
        )?.focus(),
      0,
    );
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onDismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey
        ? index <= 0
          ? items.length - 1
          : index - 1
        : index === items.length - 1
          ? 0
          : index + 1;
      event.preventDefault();
      items[next].focus();
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(first);
      document.removeEventListener("keydown", onKey, true);
      restoreFocus(opener);
    };
  }, [visible, onDismiss]);
  if (!visible) return null;
  const content = (
    <OnHeader.Provider value={false}>
      <Pressable
        accessibilityLabel="Close dialog"
        onPress={onDismiss}
        style={{
          flex: 1,
          padding: 24,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "rgba(24,12,20,0.55)",
        }}
      >
        <Pressable
          // Taps inside the card don't dismiss it.
          onPress={() => {}}
          ref={card}
          accessibilityRole="alert"
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 380,
            gap: 10,
            padding: 16,
            borderRadius: 22,
            backgroundColor: c.surface,
          }}
        >
          <T heading size={20}>
            {title}
          </T>
          {!!body && (
            <T muted size={14}>
              {body}
            </T>
          )}
          {children}
          <View
            style={
              // Three choices stack full width so long labels fit on phones.
              actions.length > 2
                ? { gap: 8, marginTop: 8 }
                : {
                    flexDirection: "row",
                    flexWrap: "wrap",
                    justifyContent: "flex-end",
                    gap: 8,
                    marginTop: 8,
                  }
            }
          >
            {actions.map((a) => {
              const destructive = a.tone === "destructive";
              const cancel = a.tone === "cancel";
              return (
                <Pressable
                  key={a.label}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !!a.disabled }}
                  disabled={a.disabled}
                  onPress={a.onPress}
                  testID={cancel ? "dialog-cancel" : undefined}
                  // @ts-expect-error react-native-web: data-* attribute
                  dataSet={cancel ? { dialogDefault: "cancel" } : undefined}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    paddingHorizontal: 16,
                    borderRadius: 999,
                    justifyContent: "center",
                    alignItems: "center",
                    borderWidth: cancel ? 1 : 0,
                    borderColor: c.border,
                    backgroundColor: destructive
                      ? c.danger
                      : cancel
                        ? c.surface
                        : c.dataSurface,
                    opacity: a.disabled ? 0.45 : pressed ? 0.75 : 1,
                  })}
                >
                  <T
                    size={14}
                    style={{
                      fontFamily: fonts.bold,
                      color: destructive ? c.onDanger : c.ink,
                    }}
                  >
                    {a.label}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </OnHeader.Provider>
  );
  // On web, bottom sheets are HTML <dialog>s in the browser's top layer, above
  // any z-index, so a Modal would sit behind them. Portal a fixed overlay into
  // the topmost open dialog (or the body) instead.
  if (Platform.OS === "web")
    return topLayerPortal(
      <View
        style={
          { position: "fixed", inset: 0, zIndex: 10000 } as unknown as ViewStyle
        }
      >
        {content}
      </View>,
    );
  return (
    <Modal
      transparent
      visible
      animationType={reduced ? "none" : "fade"}
      onRequestClose={onDismiss}
    >
      {content}
    </Modal>
  );
}
