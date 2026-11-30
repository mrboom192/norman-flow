// Focus rings only for keyboard use. Browsers can show :focus-visible when a
// sheet or dialog hands focus back to the button that opened it, even after
// a tap or click, which left a ring on the Rankings buttons. The last input
// (keyboard or pointer) is kept on <html data-input>, and webApp.css hides
// rings while it's "pointer"; the first key press brings them back.
let keyboard = false;

export function trackInputModality() {
  if (typeof document === "undefined") return;
  const set = (value: boolean) => {
    keyboard = value;
    document.documentElement.dataset.input = value ? "keyboard" : "pointer";
  };
  document.addEventListener(
    "keydown",
    (event) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) set(true);
    },
    true,
  );
  document.addEventListener("pointerdown", () => set(false), true);
}

/** Gives focus back to `element`, with a ring only after keyboard use. */
export function restoreFocus(element: HTMLElement | null | undefined) {
  if (!element?.isConnected) return;
  element.focus({
    preventScroll: true,
    focusVisible: keyboard,
  } as FocusOptions);
}
