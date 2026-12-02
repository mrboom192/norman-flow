// The admin Inbox's data and actions for the signed-in admin: every message
// with their own state, changes shown at once and saved to their own rows
// (never another admin's, never the shared message), a 5-second Undo after a
// delete or archive, and live updates. Used by the Inbox list and a message.
import { RotateCcw } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, View } from "react-native";
import {
  actionDone,
  type AdminState,
  applyAction,
  type InboxAction,
  messages,
  undoable,
  undoMs,
  unreadIn,
  withStates,
} from "../analysis/inboxState";
import {
  type InboxMessage,
  listFeedback,
  loadAdminStates,
  loadErrorParts,
  saveAdminStates,
  watchFeedback,
} from "../services/feedback";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

export type Toast = { text: string; undo?: AdminState[]; adminId?: string };

// One toast for the whole Inbox (the list and a message), so an archive or
// delete on a message page can still be undone back on the list. Each open
// Inbox screen reloads when an undo is saved.
let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const reloaders = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export function showInboxToast(t: Toast | null) {
  clearTimeout(timer);
  current = t;
  emit();
  if (t) {
    timer = setTimeout(() => {
      current = null;
      emit();
    }, undoMs);
    // Never keeps a test run (or a closing page) alive.
    (timer as { unref?: () => void }).unref?.();
  }
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useInboxToast = () =>
  useSyncExternalStore(subscribe, () => current, () => null);

/** Puts back the states from before the last delete or archive. */
export async function undoInbox() {
  const t = current;
  if (!t?.undo || !t.adminId) return;
  showInboxToast(null);
  try {
    await saveAdminStates(t.adminId, t.undo);
    reloaders.forEach((r) => r());
    showInboxToast({ text: "Undone." });
  } catch (e) {
    showInboxToast({ text: (e as Error).message });
  }
}

export function useAdminInbox() {
  const adminId = useFlow((s) => s.cloudUser?.id ?? null);
  const [items, setItems] = useState<InboxMessage[] | null>(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState("");
  // Changes being saved: a live reload mustn't put the old state back.
  const saving = useRef(0);

  const publish = (next: InboxMessage[]) => {
    setItems(next);
    useFlow.setState({ inboxUnread: unreadIn(next.map((m) => m.state)) });
  };

  const load = useCallback(() => {
    Promise.all([listFeedback(), loadAdminStates()])
      .then(([rows, states]) => {
        if (saving.current) return;
        const next = withStates(rows, states);
        setItems(next);
        setError("");
        setDetail("");
        useFlow.setState({ inboxUnread: unreadIn(next.map((m) => m.state)) });
      })
      .catch((e: unknown) => {
        const parts = loadErrorParts(e);
        setError(parts.message);
        setDetail(parts.detail);
      });
  }, []);
  // New messages (unread for this admin) and this admin's changes on other
  // devices arrive without reloading.
  useEffect(() => watchFeedback(load), [load]);
  useEffect(() => {
    load();
    reloaders.add(load);
    return () => {
      reloaders.delete(load);
    };
  }, [load]);
  const showToast = showInboxToast;

  /** Saves new states for some messages (this admin only), shown at once. */
  const save = async (next: AdminState[], before: InboxMessage[]) => {
    if (!adminId) throw new Error("Sign in again to change your inbox.");
    const byId = new Map(next.map((s) => [s.feedback_id, s]));
    publish(before.map((m) => (byId.has(m.id) ? { ...m, state: byId.get(m.id)! } : m)));
    saving.current++;
    try {
      await saveAdminStates(adminId, next);
    } catch (e) {
      publish(before);
      throw e;
    } finally {
      saving.current--;
    }
  };

  /**
   * Applies an action to messages; delete and archive get an Undo. `quiet`:
   * no toast (opening a message marks it read).
   */
  const act = async (ids: string[], action: InboxAction, quiet = false) => {
    if (!items || !ids.length) return;
    const now = new Date().toISOString();
    const picked = items.filter((m) => ids.includes(m.id));
    const prev = picked.map((m) => m.state);
    const next = prev.map((s) => applyAction(s, action, now));
    try {
      await save(next, items);
      if (!quiet)
        showToast({
          text: `${messages(picked.length)} ${actionDone[action]}.`,
          undo: undoable(action) ? prev : undefined,
          adminId: adminId ?? undefined,
        });
    } catch (e) {
      showToast({ text: (e as Error).message });
    }
  };

  /** Saves this admin's private note on a message. */
  const saveNote = async (id: string, note: string) => {
    if (!items) return;
    const m = items.find((x) => x.id === id);
    if (!m) return;
    await save([{ ...m.state, note: note.trim() || null }], items);
  };

  return { items, error, detail, load, act, saveNote };
}

/** The Undo toast: 5 seconds after a delete or archive. */
export function UndoToast() {
  const c = useTheme();
  const toast = useInboxToast();
  if (!toast) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 16, right: 16, bottom: 24, alignItems: "center" }}
    >
      <View
        testID="inbox-toast"
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          maxWidth: 480,
          width: "100%",
          paddingLeft: 16,
          paddingRight: 6,
          minHeight: 52,
          borderRadius: 16,
          backgroundColor: c.ink,
        }}
      >
        <T size={14} style={{ flex: 1, color: c.background }}>
          {toast.text}
        </T>
        {toast.undo && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Undo"
            onPress={() => void undoInbox()}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              minHeight: 44,
              paddingHorizontal: 12,
            }}
          >
            <RotateCcw size={16} color={c.background} />
            <T size={14} style={{ color: c.background, fontFamily: fonts.bold }}>
              Undo
            </T>
          </Pressable>
        )}
      </View>
    </View>
  );
}
