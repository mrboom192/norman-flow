// One tap sends. On an iPhone (Safari and the installed app), tapping a
// button while the keyboard is open first takes focus from the text box; the
// keyboard closes, the page moves, and the tap never reaches the button, so
// it took two taps. Buttons that submit a text box keep the box focused while
// pressed (`keepInputFocus`), act, then close the keyboard
// (`dismissKeyboard`) so the answer or result is visible.
import { Keyboard, Platform } from "react-native";

const prevent = (event: { preventDefault?: () => void }) =>
  event.preventDefault?.();

/**
 * Web: stops the press from taking focus from the text box (mousedown's
 * default action moves focus). Pointer and click events still reach the
 * button, so it still works with a mouse, a finger and a keyboard.
 */
export const keepInputFocus =
  Platform.OS === "web" ? { onMouseDown: prevent } : {};

/** Closes the on-screen keyboard (blurs the focused text box). */
export function dismissKeyboard() {
  if (Platform.OS !== "web") {
    Keyboard.dismiss();
    return;
  }
  if (typeof document === "undefined") return;
  const el = document.activeElement;
  if (
    el instanceof HTMLElement &&
    (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)
  )
    el.blur();
}
