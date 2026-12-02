// The admin Inbox's personal state: every admin sees every message, and each
// admin keeps their own read, archived, starred, note and deleted state for
// it (public.feedback_admin_state, supabase/migrations/
// 20261204_admin_inbox_state.sql). A message with no row is unread, not
// archived, not starred. Pure TypeScript: the views, unread counts, bulk
// changes, "delete messages before a date" and the 30-day Deleted folder.

/** One admin's own state for one message (a row of feedback_admin_state). */
export type AdminState = {
  feedback_id: string;
  read_at: string | null;
  archived: boolean;
  starred: boolean;
  note: string | null;
  deleted_at: string | null;
  purged_at: string | null;
};

/** The state of a message with no row: unread, in the inbox. */
export const freshState = (feedbackId: string): AdminState => ({
  feedback_id: feedbackId,
  read_at: null,
  archived: false,
  starred: false,
  note: null,
  deleted_at: null,
  purged_at: null,
});

export type InboxView = "inbox" | "starred" | "archived" | "deleted";
export const inboxViews: { id: InboxView; label: string }[] = [
  { id: "inbox", label: "Inbox" },
  { id: "starred", label: "Starred" },
  { id: "archived", label: "Archived" },
  { id: "deleted", label: "Deleted" },
];
/** Deleted messages stay in Deleted this long, then stop showing. */
export const deletedDays = 30;
export const sharedNote =
  "Every admin sees every message. Read, archive, star, notes and delete are just for you.";

type Message = { id: string; created_at: string };
export type WithState<M extends Message> = M & { state: AdminState };

/** Each message with this admin's state (a fresh state when there's no row). */
export function withStates<M extends Message>(
  messages: M[],
  states: AdminState[],
): WithState<M>[] {
  const byId = new Map(states.map((s) => [s.feedback_id, s]));
  return messages.map((m) => ({
    ...m,
    state: { ...freshState(m.id), ...byId.get(m.id) },
  }));
}

const days = (ms: number) => ms / 86_400_000;

/** In Deleted and still shown (under 30 days, not emptied). */
export const inDeleted = (s: AdminState, now = Date.now()) =>
  !!s.deleted_at &&
  !s.purged_at &&
  days(now - Date.parse(s.deleted_at)) < deletedDays;

/** Gone from this admin's inbox for good (emptied, or deleted over 30 days ago). */
export const gone = (s: AdminState, now = Date.now()) =>
  !!s.purged_at || (!!s.deleted_at && !inDeleted(s, now));

/** Whether a message shows in a view, for this admin. */
export function inView(s: AdminState, view: InboxView, now = Date.now()) {
  if (view === "deleted") return inDeleted(s, now);
  if (s.deleted_at || s.purged_at) return false;
  if (view === "starred") return s.starred;
  if (view === "archived") return s.archived;
  return !s.archived;
}

/** Unread messages in this admin's Inbox (the badge). */
export const unreadIn = (states: AdminState[], view: InboxView = "inbox", now = Date.now()) =>
  states.filter((s) => !s.read_at && inView(s, view, now)).length;

/** Days left before a deleted message stops showing (for "Deleted · 12 days left"). */
export const deletedDaysLeft = (s: AdminState, now = Date.now()) =>
  s.deleted_at
    ? Math.max(0, Math.ceil(deletedDays - days(now - Date.parse(s.deleted_at))))
    : deletedDays;

export type InboxAction =
  | "read"
  | "unread"
  | "archive"
  | "unarchive"
  | "star"
  | "unstar"
  | "delete"
  | "restore"
  | "purge";

/** The new state after an action (time from `nowIso`). */
export function applyAction(s: AdminState, action: InboxAction, nowIso: string): AdminState {
  switch (action) {
    case "read":
      return { ...s, read_at: s.read_at ?? nowIso };
    case "unread":
      return { ...s, read_at: null };
    case "archive":
      return { ...s, archived: true };
    case "unarchive":
      return { ...s, archived: false };
    case "star":
      return { ...s, starred: true };
    case "unstar":
      return { ...s, starred: false };
    case "delete":
      return { ...s, deleted_at: s.deleted_at ?? nowIso, purged_at: null };
    case "restore":
      return { ...s, deleted_at: null, purged_at: null };
    case "purge":
      return { ...s, purged_at: s.purged_at ?? nowIso };
  }
}

/** Short past-tense words for the toast ("3 messages deleted."). */
export const actionDone: Record<InboxAction, string> = {
  read: "marked read",
  unread: "marked unread",
  archive: "archived",
  unarchive: "moved to the inbox",
  star: "starred",
  unstar: "unstarred",
  delete: "deleted",
  restore: "restored",
  purge: "removed for good",
};
/** Actions that get the 5-second Undo toast. */
export const undoable = (a: InboxAction) => a === "delete" || a === "archive";
export const undoMs = 5000;

/** "1 message", "3 messages". */
export const messages = (n: number) => `${n} message${n === 1 ? "" : "s"}`;

/**
 * "Delete messages before a date": the messages still in this admin's inbox
 * (Inbox, Starred or Archived; not already deleted) sent before `before`,
 * optionally only those already read.
 */
export function beforeDate<M extends Message>(
  items: WithState<M>[],
  before: Date,
  onlyRead: boolean,
) {
  const cut = before.getTime();
  return items.filter(
    (m) =>
      Date.parse(m.created_at) < cut &&
      !m.state.deleted_at &&
      !m.state.purged_at &&
      (!onlyRead || !!m.state.read_at),
  );
}

/** "2026-11-30" → local midnight that day (the date picker's value). */
export function parseDay(text: string): Date | null {
  const m = text.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}
