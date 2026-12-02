// Chat history (like Claude's): each conversation is kept with a title from
// its first question. Guests keep chats only for this visit (in memory, not
// saved on the device); signed in, chats are saved to the account's
// `public.chats` table in Supabase (src/services/cloud/chats.ts). A chat
// holds only the questions and the answers, nothing else.
import { create } from "zustand";

/** One message as kept in history: the question or the answer. */
export type StoredMessage = {
  role: "bot" | "user";
  text: string;
  [key: string]: unknown;
};

export type ChatRecord = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: StoredMessage[];
};

/** The title: the first question, trimmed to 60 characters. */
export function chatTitle(firstQuestion: string) {
  const clean = firstQuestion.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 60 ? `${clean.slice(0, 59).trimEnd()}…` : clean;
}

/** A random v4 UUID (the table's primary key), from a secure source. */
export function newChatId() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Keeps only the question and answer parts of a message. */
export function storableMessage(m: StoredMessage): StoredMessage {
  // Answers keep their road list, page links and "How I got this" sources,
  // which are part of the answer; nothing about the person is added.
  const { role, text, blocks, links, target, source, sources, sourceRows } = m;
  return Object.fromEntries(
    Object.entries({
      role,
      text,
      blocks,
      links,
      target,
      source,
      sources,
      sourceRows,
    }).filter(([, v]) => v !== undefined),
  ) as StoredMessage;
}

/** "Today", "Yesterday" or "Nov 28, 2026". */
export function chatDate(iso: string, now = new Date()) {
  const d = new Date(iso);
  const day = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Newest first. */
export const newestFirst = (a: ChatRecord, b: ChatRecord) =>
  b.updatedAt.localeCompare(a.updatedAt);

type ChatState = {
  /** Guests: chats from this visit only. Signed in: the account's chats. */
  chats: ChatRecord[];
  /** The conversation on screen, if it has been saved as a chat. */
  activeId: string | null;
  /** Whose chats `chats` holds: a user id, or null for this visit's guest chats. */
  owner: string | null;
  /** Loading the account's chats, and the last load error (shown in red). */
  loading: boolean;
  error: string;
  /** The chat box has focus on a phone: the tab bar hides for the keyboard. */
  typing: boolean;
  /** Height of the chat's text box and suggested questions (the install banner sits above it). */
  inputHeight: number;
};

/** Not persisted: guest chats end with the visit; account chats load from Supabase. */
export const useChats = create<ChatState>(() => ({
  chats: [],
  activeId: null,
  owner: null,
  loading: false,
  error: "",
  typing: false,
  inputHeight: 0,
}));

/** Adds or replaces a chat in the list. */
export function putChat(chat: ChatRecord) {
  useChats.setState((s) => ({
    chats: [chat, ...s.chats.filter((c) => c.id !== chat.id)].sort(newestFirst),
  }));
}
