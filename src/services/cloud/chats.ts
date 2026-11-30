// The account's chats in Supabase (table `public.chats`, created by the
// "Chats" SQL in supabase/schema.sql). Row-level security limits every query
// to the signed-in user's own rows. Each row holds the title, the dates and
// the messages (questions and answers) only.
import { useFlow } from "../../store/useFlow";
import {
  type ChatRecord,
  newestFirst,
  putChat,
  storableMessage,
  useChats,
} from "../chatHistory";
import { requireOnline } from "../network";
import { getSupabase } from "./client";

/** The SQL that creates the chats table (also in supabase/schema.sql). */
export const chatsTableSql = `create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chats_user_updated_idx
  on public.chats (user_id, updated_at desc);
alter table public.chats enable row level security;
drop policy if exists "Read own chats" on public.chats;
create policy "Read own chats" on public.chats
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Add own chats" on public.chats;
create policy "Add own chats" on public.chats
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Change own chats" on public.chats;
create policy "Change own chats" on public.chats
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Delete own chats" on public.chats;
create policy "Delete own chats" on public.chats
  for delete to authenticated using (auth.uid() = user_id);
notify pgrst, 'reload schema';`;

export const chatsTableMissing =
  "Chats can’t be saved yet: the database has no chats table. Run the “Chats” SQL from supabase/schema.sql in the Supabase SQL Editor.";

type DbError = { code?: string; message?: string } | null;
/** The table is missing: Postgres (42P01) or PostgREST's schema cache (PGRST205). */
export const isMissingTable = (e: DbError) =>
  Boolean(
    e &&
    (e.code === "42P01" ||
      e.code === "PGRST205" ||
      /relation .*chats.* does not exist|table 'public\.chats'/i.test(
        e.message ?? "",
      )),
  );
function chatError(e: NonNullable<DbError>) {
  if (isMissingTable(e)) return new Error(chatsTableMissing);
  if (/fetch|network/i.test(e.message ?? ""))
    return new Error(
      "Couldn’t reach your account. Check your connection and try again.",
    );
  return new Error(
    e.message || `Couldn’t save the chat (${e.code ?? "error"}).`,
  );
}

type Row = {
  id: string;
  title: string;
  messages: ChatRecord["messages"];
  created_at: string;
  updated_at: string;
};
const toRecord = (r: Row): ChatRecord => ({
  id: r.id,
  title: r.title,
  messages: r.messages ?? [],
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function client() {
  requireOnline();
  const supabase = getSupabase();
  const user = useFlow.getState().cloudUser;
  if (!supabase || !user) throw new Error("Sign in to save your chats.");
  return { supabase, user };
}

/** Loads the account's chats, newest first, into the chat list. */
export async function loadCloudChats() {
  const { supabase, user } = client();
  const { data, error } = await supabase
    .from("chats")
    .select("id, title, messages, created_at, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw chatError(error);
  const chats = ((data ?? []) as Row[]).map(toRecord).sort(newestFirst);
  useChats.setState({ chats, owner: user.id });
  return chats;
}

/** Saves (adds or updates) one chat in the account. */
export async function saveCloudChat(chat: ChatRecord) {
  const { supabase } = client();
  const { error } = await supabase.from("chats").upsert({
    id: chat.id,
    title: chat.title,
    messages: chat.messages.map(storableMessage),
    created_at: chat.createdAt,
    updated_at: chat.updatedAt,
  });
  if (error) throw chatError(error);
}

export async function renameCloudChat(id: string, title: string) {
  const { supabase } = client();
  const { error } = await supabase.from("chats").update({ title }).eq("id", id);
  if (error) throw chatError(error);
}

export async function deleteCloudChat(id: string) {
  const { supabase } = client();
  const { error } = await supabase.from("chats").delete().eq("id", id);
  if (error) throw chatError(error);
}

/** Deletes every chat in the account (row-level security limits it to theirs). */
export async function deleteAllCloudChats() {
  const { supabase, user } = client();
  const { error } = await supabase
    .from("chats")
    .delete()
    .eq("user_id", user.id);
  if (error) throw chatError(error);
}

// --- One place for the chat screen: guests in memory, accounts in Supabase.

const signedIn = () => Boolean(useFlow.getState().cloudUser);

/** Puts the chat in the list and, signed in, saves it to the account. */
export async function keepChat(chat: ChatRecord) {
  putChat(chat);
  useChats.setState({ activeId: chat.id });
  if (signedIn()) await saveCloudChat(chat);
}

export async function renameChat(id: string, title: string) {
  const clean = title.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!clean) throw new Error("Enter a name.");
  if (signedIn()) await renameCloudChat(id, clean);
  useChats.setState((s) => ({
    chats: s.chats.map((c) => (c.id === id ? { ...c, title: clean } : c)),
  }));
}

export async function deleteChat(id: string) {
  if (signedIn()) await deleteCloudChat(id);
  useChats.setState((s) => ({
    chats: s.chats.filter((c) => c.id !== id),
    activeId: s.activeId === id ? null : s.activeId,
  }));
}

/**
 * Switches the list to whoever is signed in: the account's chats (loaded
 * from Supabase, errors kept for the Chats sheet), or an empty guest list.
 */
export async function syncChatsFor(userId: string | null) {
  if (useChats.getState().owner !== userId)
    useChats.setState({ chats: [], activeId: null, owner: userId, error: "" });
  if (!userId) return;
  useChats.setState({ loading: true, error: "" });
  try {
    await loadCloudChats();
  } catch (e) {
    useChats.setState({ error: e instanceof Error ? e.message : String(e) });
  } finally {
    useChats.setState({ loading: false });
  }
}

export async function deleteAllChats() {
  if (signedIn()) await deleteAllCloudChats();
  useChats.setState({ chats: [], activeId: null });
}
