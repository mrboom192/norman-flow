// Citizen feedback to the City: sending (guests and signed-in users, with up
// to 3 photos), "My reports", and the admin inbox calls. Separate from the
// analysis: nothing here touches the rankings, the data files or the chatbot.
// The database rules (supabase/migrations/20261201_admin_feedback.sql) decide
// who can read or change what; the app only follows them.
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
};

export const bucket = "feedback-photos";
export const feedbackNote =
  "This is not for emergencies. For danger on the road, call 911. For official service requests, use the City of Norman’s service request system.";
export const sentMessage = "Sent to the City inbox.";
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
) {
  requireOnline();
  const client = getSupabase();
  if (!client) throw new Error(notSetUp);
  const id = newFeedbackId();
  const paths: string[] = [];
  for (const [i, photo] of photos.slice(0, feedbackLimits.photos).entries()) {
    const path = `${id}/${i}.jpg`;
    const { error } = await client.storage
      .from(bucket)
      .upload(path, photo, { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error("A photo couldn’t be uploaded. Please try again.");
    paths.push(path);
  }
  const trim = (s: string) => s.trim() || null;
  const { error } = await client.from("feedback").insert({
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
  });
  if (error)
    throw new Error(
      /limit/i.test(error.message)
        ? "Daily feedback limit reached. Please try again tomorrow."
        : "Your feedback couldn’t be sent. Please try again.",
    );
  return id;
}

const columns =
  "id, created_at, user_id, name, email, category, subject, message, segment_key, lat, lng, status, photo_paths";

/** The signed-in sender's own messages ("My reports"). */
export async function myReports(userId: string) {
  const client = getSupabase();
  if (!client) return [];
  const { data, error } = await client
    .from("feedback")
    .select("id, created_at, category, subject, status")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Couldn’t load your reports.");
  return data as Pick<
    Feedback,
    "id" | "created_at" | "category" | "subject" | "status"
  >[];
}

// ---- Admin inbox (the database refuses all of this for non-admins) --------

export async function listFeedback() {
  const client = getSupabase();
  if (!client) return [];
  const { data, error } = await client
    .from("feedback")
    .select(columns)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Couldn’t load the inbox.");
  return (data ?? []) as Feedback[];
}

export async function getFeedback(id: string) {
  const client = getSupabase();
  if (!client) return null;
  const { data, error } = await client
    .from("feedback")
    .select(columns)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Couldn’t load this message.");
  return data as Feedback | null;
}

/** Mark read or unread, or archive: the only change admins can make. */
export async function setFeedbackStatus(id: string, status: FeedbackStatus) {
  requireOnline();
  const client = getSupabase();
  if (!client) throw new Error(notSetUp);
  const { error } = await client.from("feedback").update({ status }).eq("id", id);
  if (error) throw new Error("Couldn’t update this message.");
}

export async function unreadCount() {
  const client = getSupabase();
  if (!client) return 0;
  const { count, error } = await client
    .from("feedback")
    .select("id", { count: "exact", head: true })
    .eq("status", "new");
  return error ? 0 : (count ?? 0);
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

/** Calls back whenever feedback arrives or changes (admins only). */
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
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}

/** Inbox filters and search. */
export type InboxFilter = "all" | "unread" | "archived" | FeedbackCategory;
export function filterInbox(items: Feedback[], filter: InboxFilter, query: string) {
  const q = query.trim().toLowerCase();
  return items.filter((f) => {
    if (filter === "archived" ? f.status !== "archived" : f.status === "archived")
      return false;
    if (filter === "unread" && f.status !== "new") return false;
    if (
      filter !== "all" &&
      filter !== "unread" &&
      filter !== "archived" &&
      f.category !== filter
    )
      return false;
    if (!q) return true;
    return [f.subject, f.message, f.name, f.email, categoryLabel(f.category)]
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
