import { restoreFocus } from "../services/focusRing";
import { useEffect, useId, useRef } from "react";
import { View } from "react-native";
import { useTheme } from "../theme";
import { DialogTitle, type SheetProps } from "./DialogTitle";
import { OnHeader } from "./ui";
import "./desktopSheet.css";

const CLOSE_MS = 220;
const phoneQuery = "(max-width: 767px)";

/**
 * Web sheet on a native <dialog> (browser top layer). Phones get a bottom sheet
 * that slides up and can be swiped down from its handle or title; wider screens
 * get a centered dialog that fades and scales in. Closing animates out first.
 */
export function Sheet({
  title,
  visible,
  onClose,
  onDismiss,
  children,
}: SheetProps) {
  const c = useTheme();
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  // The control that opened the sheet gets focus back when it closes.
  const opener = useRef<HTMLElement | null>(null);
  const swipe = useRef<{
    id: number;
    y: number;
    dy: number;
    time: number;
  } | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (visible) {
      dialog.classList.remove("is-closing");
      dialog.style.removeProperty("--sheet-drag");
      if (!dialog.open) {
        opener.current = document.activeElement as HTMLElement | null;
        dialog.showModal();
      }
      return;
    }
    if (!dialog.open) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    dialog.classList.add("is-closing");
    const timer = setTimeout(
      () => {
        dialog.close();
        dialog.classList.remove("is-closing");
        dialog.style.removeProperty("--sheet-drag");
        restoreFocus(opener.current);
        opener.current = null;
        onDismiss?.();
      },
      reduced ? 0 : CLOSE_MS,
    );
    return () => clearTimeout(timer);
  }, [visible, onDismiss]);

  const setDrag = (dy: number) =>
    ref.current?.style.setProperty("--sheet-drag", `${dy}px`);

  return (
    <dialog
      ref={ref}
      className="desktop-sheet-dialog"
      aria-labelledby={titleId}
      style={{
        backgroundColor: c.surface,
        color: c.ink,
        boxShadow: c.floatShadow,
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
    >
      {/* A sheet opened from a header button doesn't take the header's text colors. */}
      <OnHeader.Provider value={false}>
        <div
          className="sheet-grab"
          onPointerDown={(e) => {
            if (!window.matchMedia(phoneQuery).matches) return;
            if ((e.target as HTMLElement).closest("button")) return;
            swipe.current = {
              id: e.pointerId,
              y: e.clientY,
              dy: 0,
              time: e.timeStamp,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            ref.current?.classList.add("is-dragging");
          }}
          onPointerMove={(e) => {
            const s = swipe.current;
            if (!s || s.id !== e.pointerId) return;
            // Follow the finger downward; resist dragging upward.
            const raw = e.clientY - s.y;
            s.dy = raw > 0 ? raw : raw / 6;
            setDrag(s.dy);
          }}
          onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            ref.current?.classList.remove("is-dragging");
            if (!s) return;
            const velocity = s.dy / Math.max(1, e.timeStamp - s.time);
            if (s.dy > 110 || (s.dy > 24 && velocity > 0.5)) onClose();
            else setDrag(0);
          }}
          onPointerCancel={() => {
            swipe.current = null;
            ref.current?.classList.remove("is-dragging");
            setDrag(0);
          }}
        >
          <div className="sheet-handle" style={{ backgroundColor: c.border }} />
          <DialogTitle title={title} titleId={titleId} onClose={onClose} />
        </div>
        <div className="desktop-sheet-content">
          <View style={{ gap: 14, paddingHorizontal: 16, paddingBottom: 24 }}>
            {children}
          </View>
        </div>
      </OnHeader.Provider>
    </dialog>
  );
}
