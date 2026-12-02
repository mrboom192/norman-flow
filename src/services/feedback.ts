// Citizen feedback to the City: sending (guests and signed-in users, with up
// to 3 photos), "My reports", and the admin inbox calls. Separate from the
// analysis: nothing here touches the rankings, the data files or the chatbot.
// The database rules (supabase/migrations/20261201_admin_feedback.sql) decide
// who can read or change what; the app only follows them.
import {
  type AdminState,
  type InboxView,
  inView,
  unreadIn,
  withStates,
  type WithState,
} from "../analysis/inboxState";
import { getSupabase } from "./cloud/client";
import { feedbackLimits } from "./feedbackLimits";
import { requireOnline } from "./network";

export { feedbackLimits, recentSends, sendAllowed } from "./feedbackLimits";

export const feedbackCategories = [
  { id: "road", label: "Road damage / pothole" },
  { id: "traffic", label: "Traffic or signals" },
  { id: "data", label: "Data in this app" },
  { id: "other", label: "Other" },
] as const;
export type FeedbackCategory = (typeof feedbackCategories)[number]["id"];
export const categoryLabel = (id: string) =>
  feedbackCategories.find((c) => c.id === id)?.label ?? "Other";

export type FeedbackStatus = "new" | "read" | "archived";
export type Feedback = {
  id: string;
  created_at: string;
  user_id: string | null;
  name: string | null;
  email: string | null;
  category: FeedbackCategory;
  subject: string | null;
  message: string;
  segment_key: string | null;
  lat: number | null;
  lng: number | null;
  status: FeedbackStatus;
  photo_paths: string[];
  /** When the sender last edited it (null: never). */
  edited_at: string | null;
};

export const bucket = "feedback-photos";
export const feedbackNote =
  "This is not for emergencies. For danger on the road, call 911. For official service requests, use the City of Norman’s service request system.";
export const sentMessage = "Sent to the City inbox.";
export const feedbackContactNote =
  "If you add your name or email, City admins can see them with your report so they can reply.";
export const notSetUp =
  "Feedback can’t be sent from this copy of the app: the City inbox isn’t set up.";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FeedbackDraft = {
  category: FeedbackCategory;
  subject: string;
  message: string;
  name: string;
  email: string;
  segmentKey?: string;
  lat?: number;
  lng?: number;
};

/** What's wrong with a draft, field by field (empty when it can be sent). */
export function checkDraft(d: FeedbackDraft) {
  const errors: Partial<Record<"message" | "subject" | "email" | "name", string>> =
    {};
  const message = d.message.trim();
  if (!message) errors.message = "Write a message.";
  else if (message.length > feedbackLimits.messageMax)
    errors.message = `Keep it under ${feedbackLimits.messageMax.toLocaleString("en-US")} characters.`;
  if (d.subject.trim().length > feedbackLimits.subjectMax)
    errors.subject = `Keep the subject under ${feedbackLimits.subjectMax} characters.`;
  if (d.name.trim().length > feedbackLimits.nameMax)
    errors.name = `Keep the name under ${feedbackLimits.nameMax} characters.`;
  const email = d.email.trim();
  if (email && (!emailPattern.test(email) || email.length > feedbackLimits.emailMax))
    errors.email = "Check the email address, or leave it blank.";
  return errors;
}

/** How long a sender can edit a report (the database checks it too). */
export const editWindowMs = 20 * 60_000;
/** Milliseconds left to edit a report sent at `sentAt` (0 when it's over). */
export const editTimeLeft = (sentAt: number, now = Date.now()) =>
  Math.max(0, sentAt + editWindowMs - now);
/** "19:05" for the countdown. */
export function formatTimeLeft(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A random edit key for a guest's report: kept on the device only. */
export function newEditKey() {
  const b = new Uint8Array(32);
  globalThis.crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
/** The SHA-256 hash (hex) stored on the row instead of the key. */
export async function hashEditKey(key: string) {
  const data = new TextEncoder().encode(key);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

/** A report this device sent: what it needs to edit it later. */
export type SentReport = {
  id: string;
  /** When it was sent (device time). */
  sentAt: number;
  /** Guests only: the edit key (only its hash is on the server). */
  key?: string;
  userId: string | null;
  draft: FeedbackDraft;
  photoPaths: string[];
};

/** A new random id (the photo folder is named after it). */
export function newFeedbackId() {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Sends feedback: the photos go into a new folder named after the message's
 * id, then the message itself. Guests can send; nothing comes back (senders
 * can't read the inbox), so there's no reply promise.
 */
export async function sendFeedback(
  draft: FeedbackDraft,
  photos: Blob[],
  userId: string | null,
): Promise<SentReport> {
  requireOnline();
  const client = getSupabase();
  if (!client) throw new Error(notSetUp);
  const id = newFeedbackId();
  const paths = await uploadPhotos(id, photos, []);
  // Guests edit later with a key only this device keeps; the row stores
  // only its hash.
  const trim = (s: string) => s.trim() || null;
  const row: Record<string, unknown> = {
    id,
    user_id: userId,
    category: draft.category,
    subject: trim(draft.subject),
    message: draft.message.trim(),
    name: trim(draft.name),
    email: trim(draft.email),
    segment_key: draft.segmentKey ?? null,
    lat: draft.lat ?? null,
    lng: draft.lng ?? null,
    photo_paths: paths,
  };
  let key = userId ? undefined : newEditKey();
  let { error } = await client
    .from("feedback")
    .insert(key ? { ...row, edit_key_hash: await hashEditKey(key) } : row);
  // Before the editing SQL (20261202_feedback_edits.sql) has run there's no
  // edit_key_hash column: send without it (that report can't be edited).
  if (error && key && /edit_key_hash|PGRST204/i.test(`${error.code} ${error.message}`)) {
    key = undefined;
    ({ error } = await client.from("feedback").insert(row));
  }
  if (error)
    throw new Error(
      /limit/i.test(error.message)
        ? "Daily feedback limit reached. Please try again tomorrow."
        : "Your feedback couldn’t be sent. Please try again.",
    );
  return { id, sentAt: Date.now(), key, userId, draft, photoPaths: paths };
}

/**
 * Uploads photos into a report's folder as 0.jpg–9.jpg, skipping names
 * already used (kept photos, or ones removed while editing, which stay in
 * storage).
 */
async function uploadPhotos(id: string, photos: Blob[], used: string[]) {
  const client = getSupabase();
  if (!client) throw new Error(notSetUp);
  const paths: string[] = [];
  let n = 0;
  for (const photo of photos.slice(0, feedbackLimits.photos)) {
    for (; ; n++) {
      if (n > 9) throw new Error("No room for more photos on this report.");
      const path = `${id}/${n}.jpg`;
      if (used.includes(path)) continue;
      const { error } = await client.storage
        .from(bucket)
        .upload(path, photo, { contentType: "image/jpeg", upsert: false });
      if (!error) {
        paths.push(path);
        n++;
        break;
      }
      // Taken by a photo removed earlier: try the next name.
      if (/exist|duplicate/i.test(error.message)) continue;
      throw new Error("A photo couldn’t be uploaded. Please try again.");
    }
  }
  return paths;
}

/**
 * Edits a report within 20 minutes of sending: the same fields as sending,
 * the photos kept plus any new ones (3 at most). The database checks the
 * sender (account, or the guest's device key) and the 20 minutes; the status
 * can't be changed.
 */
export async function editFeedback(
  report: Pick<SentReport, "id" | "key">,
  draft: FeedbackDraft,
  kept: string[],
  added: Blob[],
) {
  requireOnline();
  const client = getSupabase();
  if (!client) throw new Error(notSetUp);
  const fresh = await uploadPhotos(
    report.id,
    added.slice(0, Math.max(0, feedbackLimits.photos - kept.length)),
    kept,
  );
  const photoPaths = [...kept, ...fresh].slice(0, feedbackLimits.photos);
  const { error } = await client.rpc("edit_feedback", {
    report_id: report.id,
    edit_key: report.key ?? null,
    new_category: draft.category,
    new_subject: draft.subject,
    new_message: draft.message,
    new_name: draft.name,
    new_email: draft.email,
    new_segment_key: draft.segmentKey ?? null,
    new_lat: draft.lat ?? null,
    new_lng: draft.lng ?? null,
    new_photo_paths: photoPaths,
  });
  if (error)
    throw new Error(
      /no longer be edited/i.test(error.message)
        ? "This report can no longer be edited."
        : /only edit reports you sent/i.test(error.message)
          ? "You can only edit reports you sent, from the same device."
          : "Your changes couldn’t be saved. Please try again.",
    );
  return photoPaths;
}

/** Columns every version of the feedback table has (the first migration). */
const baseColumns =
  "id, created_at, user_id, name, email, category, subject, message, segment_key, lat, lng, status, photo_paths";
/**
 * Columns added by later migrations. Reads ask for them, and leave them out
 * if the database doesn't have them yet, so an older setup still loads.
 * (`edited_at`: 20261202_feedback_edits.sql.)
 */
export const newerColumns = ["edited_at"] as const;

export const setupIncomplete =
  "Database setup incomplete: run the latest SQL in supabase/migrations";

/** A load failure, with the database's reason for admins (`detail`). */
export class FeedbackLoadError extends Error {
  detail: string;
  constructor(message: string, detail: string) {
    super(message);
    this.detail = detail;
  }
}

/** The message and, for a load failure, the database's reason. */
export const loadErrorParts = (e: unknown) => ({
  message: e instanceof Error ? e.message : String(e),
  detail: e instanceof FeedbackLoadError ? e.detail : "",
});

type DbError = { code?: string; message?: string } | null;

/** True when the database says a column (or the table) doesn't exist. */
export const isMissingColumn = (error: DbError) =>
  !!error &&
  (["42703", "PGRST204", "42P01", "PGRST205"].includes(error.code ?? "") ||
    /column .* does not exist|could not find the .* column|does not exist/i.test(
      error.message ?? "",
    ));

const reasonOf = (error: DbError) =>
  isMissingColumn(error)
    ? setupIncomplete
    : error?.message || "The database didn’t say why.";

/**
 * Runs a feedback read with every column, then again without the newer
 * columns if the database doesn't have them. Rows always carry the newer
 * fields (null when missing).
 */
export async function readFeedback<R>(
  run: (columns: string) => PromiseLike<{ data: R | null; error: DbError }>,
  failure: string,
): Promise<R | null> {
  let { data, error } = await run(`${baseColumns}, ${newerColumns.join(", ")}`);
  if (error && isMissingColumn(error)) ({ data, error } = await run(baseColumns));
  if (error) throw new FeedbackLoadError(failure, reasonOf(error));
  const fill = (row: object) => ({
    ...Object.fromEntries(newerColumns.map((c) => [c, null])),
    ...row,
  });
  if (Array.isArray(data)) return data.map(fill) as R;
  return data ? (fill(data as object) as R) : data;
}

/** The signed-in sender's own reports ("My reports"), newest first. */
export async function myReports(userId: string) {
  const client = getSupabase();
  if (!client) return [];
  const data = await readFeedback(
    (columns) =>
      client
        .from("feedback")
        .select(columns)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
    "Couldn’t load your reports.",
  );
  return (data ?? []) as unknown as Feedback[];
}

/** A report as the edit form needs it. */
export const draftOf = (f: Feedback): FeedbackDraft => ({
  category: f.category,
  subject: f.subject ?? "",
  message: f.message,
  name: f.name ?? "",
  email: f.email ?? "",
  segmentKey: f.segment_key ?? undefined,
  lat: f.lat ?? undefined,
  lng: f.lng ?? undefined,
});

// ---- Admin inbox (the database refuses all of this for non-admins) --------
// Every admin sees every message; each admin's read, archived, starred, note
// and deleted state is their own (public.feedback_admin_state). The shared
// feedback.status column is left for senders' "My reports".

const page = 1000;

/** Every message, newest first (paged, so nothing is cut off). */
export async function listFeedback() {
  const client = getSupabase();
  if (!client) return [];
  const all: Feedback[] = [];
  for (let from = 0; ; from += page) {
    const data = await readFeedback(
      (columns) =>
        client
          .from("feedback")
          .select(columns)
          .order("created_at", { ascending: false })
          .range(from, from + page - 1),
      "Couldn’t load the inbox.",
    );
    const rows = (data ?? []) as unknown as Feedback[];
    all.push(...rows);
    if (rows.length < page) return all;
  }
}

export async function getFeedback(id: string) {
  const client = getSupabase();
  if (!client) return null;
  const data = await readFeedback(
    (columns) => client.from("feedback").select(columns).eq("id", id).maybeSingle(),
    "Couldn’t load this message.",
  );
  return data as unknown as Feedback | null;
}

export const stateTableMissing =
  "Database setup incomplete: run supabase/migrations/20261204_admin_inbox_state.sql";
const stateColumns =
  "feedback_id, read_at, archived, starred, note, deleted_at, purged_at";

/** This admin's own state rows (the database only returns their own). */
export async function loadAdminStates(ids?: string[]): Promise<AdminState[]> {
  const client = getSupabase();
  if (!client) return [];
  const all: AdminState[] = [];
  for (let from = 0; ; from += page) {
    let q = client.from("feedback_admin_state").select(stateColumns);
    if (ids) q = q.in("feedback_id", ids);
    const { data, error } = await q.range(from, from + page - 1);
    if (error)
      throw new FeedbackLoadError(
        "Couldn’t load your inbox.",
        isMissingColumn(error) ? stateTableMissing : reasonOf(error),
      );
    const rows = (data ?? []) as AdminState[];
    all.push(...rows);
    if (rows.length < page) return all;
  }
}

/**
 * Saves this admin's state for some messages (insert or update their own
 * rows). Never touches the shared message or another admin's rows.
 */
export async function saveAdminStates(adminId: string, states: AdminState[]) {
  requireOnline();
  const client = getSupabase();
  if (!client) throw new Error(notSetUp);
  for (let i = 0; i < states.length; i += 500) {
    const rows = states.slice(i, i + 500).map((s) => ({
      feedback_id: s.feedback_id,
      admin_id: adminId,
      read_at: s.read_at,
      archived: s.archived,
      starred: s.starred,
      note: s.note,
      deleted_at: s.deleted_at,
      purged_at: s.purged_at,
    }));
    const { error } = await client
      .from("feedback_admin_state")
      .upsert(rows, { onConflict: "feedback_id,admin_id" });
    if (error)
      throw new Error(
        isMissingColumn(error) ? stateTableMissing : "Couldn’t update your inbox. Please try again.",
      );
  }
}

/** This admin's unread messages in their Inbox (the Menu badge). */
export async function unreadCount() {
  const client = getSupabase();
  if (!client) return 0;
  try {
    const [messages, states] = await Promise.all([
      listFeedback(),
      loadAdminStates(),
    ]);
    return unreadIn(withStates(messages, states).map((m) => m.state));
  } catch {
    return 0;
  }
}

/** Short-lived links to private photos (admins only). */
export async function photoUrls(paths: string[]) {
  const client = getSupabase();
  if (!client || !paths.length) return [];
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrls(paths, 3600);
  if (error) return [];
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

/**
 * Calls back whenever feedback arrives or changes, or this admin's own state
 * changes on another device (admins only; Realtime follows the policies).
 */
export function watchFeedback(onChange: () => void) {
  const client = getSupabase();
  if (!client) return () => {};
  const channel = client
    // A name of its own, so the badge and the inbox page don't share one.
    .channel(`feedback-inbox-${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "feedback" },
      onChange,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "feedback_admin_state" },
      onChange,
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}

export type InboxMessage = WithState<Feedback>;
/** Inbox filters inside a view: all, unread or one category. */
export type InboxFilter = "all" | "unread" | FeedbackCategory;
export function filterInbox(
  items: InboxMessage[],
  view: InboxView,
  filter: InboxFilter,
  query: string,
  now = Date.now(),
) {
  const q = query.trim().toLowerCase();
  return items.filter((f) => {
    if (!inView(f.state, view, now)) return false;
    if (filter === "unread" && f.state.read_at) return false;
    if (filter !== "all" && filter !== "unread" && f.category !== filter)
      return false;
    if (!q) return true;
    return [f.subject, f.message, f.name, f.email, f.state.note, categoryLabel(f.category)]
      .filter(Boolean)
      .some((s) => s!.toLowerCase().includes(q));
  });
}

/** The first line of a message, for the inbox list. */
export const firstLine = (message: string) =>
  message.split(/\r?\n/).find((l) => l.trim())?.trim() ?? "";

/** A "Reply by email" link, or null without an email. */
export function replyLink(f: Pick<Feedback, "email" | "subject" | "category">) {
  if (!f.email) return null;
  const subject = `Re: ${f.subject || categoryLabel(f.category)}`;
  return `mailto:${encodeURIComponent(f.email)}?subject=${encodeURIComponent(subject)}`;
}

/** "3:05 PM" today, "Nov 30" before. */
export function shortDate(iso: string, now = new Date()) {
  const d = new Date(iso);
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "Mon, Dec 1, 2026, 3:05 PM" for the message page. */
export const longDate = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
