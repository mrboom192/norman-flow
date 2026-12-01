// Chat history (Chats sheet, account chats in Supabase, guest chats for the
// visit), the phone keyboard (tab bar hides while typing), and the Rankings
// value chip (label below with room; no number in V/C-view pills).
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SegmentResult } from "../src/analysis/types";
import {
  chatDate,
  chatTitle,
  type ChatRecord,
  newChatId,
  storableMessage,
  useChats,
} from "../src/services/chatHistory";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

// A fake `chats` table for one signed-in user (as row-level security shows it).
type Row = Record<string, unknown>;
let mockRows: Row[] = [];
let mockMissing = false;
const mockCalls: { op: string; arg?: unknown; eq?: [string, unknown] }[] = [];
const mockClient = {
  from: (table: string) => {
    const call: { op: string; arg?: unknown; eq?: [string, unknown] } = {
      op: "select",
    };
    const run = async () => {
      mockCalls.push(call);
      if (mockMissing || table !== "chats")
        return {
          data: null,
          error: {
            code: "PGRST205",
            message:
              "Could not find the table 'public.chats' in the schema cache",
          },
        };
      if (call.op === "upsert") {
        const row = call.arg as Row;
        mockRows = [row, ...mockRows.filter((r) => r.id !== row.id)];
      } else if (call.op === "update" && call.eq)
        mockRows = mockRows.map((r) =>
          r.id === call.eq![1] ? { ...r, ...(call.arg as Row) } : r,
        );
      else if (call.op === "delete" && call.eq)
        mockRows =
          call.eq[0] === "user_id"
            ? []
            : mockRows.filter((r) => r.id !== call.eq![1]);
      return { data: call.op === "select" ? mockRows : null, error: null };
    };
    const chain = {
      select: () => chain,
      order: () => chain,
      upsert: (arg: unknown) => {
        call.op = "upsert";
        call.arg = arg;
        return chain;
      },
      update: (arg: unknown) => {
        call.op = "update";
        call.arg = arg;
        return chain;
      },
      delete: () => {
        call.op = "delete";
        return chain;
      },
      eq: (col: string, value: unknown) => {
        call.eq = [col, value];
        return chain;
      },
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
        run().then(ok, bad),
    };
    return chain;
  },
};
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => mockClient,
  authRedirectUrl: () => "https://example.test/menu",
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const cloud =
  require("../src/services/cloud/chats") as typeof import("../src/services/cloud/chats");
const { ChatsSheet, guestChatsNote } =
  require("../src/components/ChatHistory") as typeof import("../src/components/ChatHistory");
const { SegmentRow } =
  require("../src/components/SegmentRow") as typeof import("../src/components/SegmentRow");
/* eslint-enable @typescript-eslint/no-require-imports */

const read = (path: string) =>
  readFileSync(join(__dirname, "..", path), "utf8");

const chat = (id: string, title: string, updatedAt: string): ChatRecord => ({
  id,
  title,
  createdAt: updatedAt,
  updatedAt,
  messages: [
    { role: "user", text: title },
    { role: "bot", text: "An answer." },
  ],
});

beforeEach(() => {
  mockRows = [];
  mockMissing = false;
  mockCalls.length = 0;
  useChats.setState({
    chats: [],
    activeId: null,
    owner: null,
    loading: false,
    error: "",
    typing: false,
  });
  useFlow.setState({
    online: true,
    cloudAvailable: true,
    cloudUser: { id: "user-1", email: "a@example.test", username: "halazxia" },
    showStatusLabels: true,
  });
});

it("titles a chat from its first question and dates it", () => {
  expect(chatTitle("  What’s #1   in Ward 3? ")).toBe("What’s #1 in Ward 3?");
  expect(chatTitle("x".repeat(80))).toHaveLength(60);
  expect(chatTitle("")).toBe("New chat");
  const now = new Date("2026-11-30T15:00:00");
  expect(chatDate("2026-11-30T09:00:00", now)).toBe("Today");
  expect(chatDate("2026-11-29T09:00:00", now)).toBe("Yesterday");
  expect(chatDate("2026-11-20T09:00:00", now)).toBe("Nov 20, 2026");
  expect(newChatId()).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
});

it("keeps only the question and answer parts of a message", () => {
  expect(
    storableMessage({
      role: "user",
      text: "hi",
      password: "secret",
      email: "a@example.test",
    }),
  ).toEqual({ role: "user", text: "hi" });
});

it("signed in: saves to the account, lists newest first, renames and deletes", async () => {
  await cloud.keepChat(chat(newChatId(), "First", "2026-11-29T10:00:00Z"));
  const second = chat(newChatId(), "Second", "2026-11-30T10:00:00Z");
  await cloud.keepChat(second);
  // Only the id, title, messages and dates go to Supabase.
  const saved = mockCalls.find((c) => c.op === "upsert")!.arg as Row;
  expect(Object.keys(saved).sort()).toEqual(
    ["created_at", "id", "messages", "title", "updated_at"].sort(),
  );
  expect(useChats.getState().activeId).toBe(second.id);

  useChats.setState({ chats: [] });
  const loaded = await cloud.loadCloudChats();
  expect(loaded.map((c) => c.title)).toEqual(["Second", "First"]);

  await cloud.renameChat(second.id, "  Ward 3  question ");
  expect(useChats.getState().chats[0].title).toBe("Ward 3 question");
  expect(mockRows.find((r) => r.id === second.id)?.title).toBe(
    "Ward 3 question",
  );

  await cloud.deleteChat(second.id);
  expect(mockRows.map((r) => r.title)).toEqual(["First"]);
  await cloud.deleteAllChats();
  expect(mockRows).toEqual([]);
  expect(useChats.getState().chats).toEqual([]);
  expect(mockCalls.at(-1)).toMatchObject({
    op: "delete",
    eq: ["user_id", "user-1"],
  });
});

it("guests keep chats for this visit only, never in Supabase", async () => {
  useFlow.setState({ cloudUser: null });
  await cloud.keepChat(chat(newChatId(), "Guest chat", "2026-11-30T10:00:00Z"));
  expect(useChats.getState().chats.map((c) => c.title)).toEqual(["Guest chat"]);
  expect(mockCalls).toEqual([]);
  // Not saved on the device either.
  expect(read("src/services/chatHistory.ts")).not.toMatch(/persist\(/);
});

it("says the chats table is missing, with the SQL to run", async () => {
  mockMissing = true;
  await expect(
    cloud.keepChat(chat(newChatId(), "Hi", "2026-11-30T10:00:00Z")),
  ).rejects.toThrow(cloud.chatsTableMissing);
  await cloud.syncChatsFor("user-1");
  expect(useChats.getState().error).toBe(cloud.chatsTableMissing);
  const sql = cloud.chatsTableSql;
  expect(sql).toMatch(/create table if not exists public\.chats/);
  expect(sql).toMatch(/enable row level security/);
  for (const op of ["select", "insert", "update", "delete"])
    expect(sql).toMatch(new RegExp(`for ${op} to authenticated`));
  expect(sql).toMatch(/on delete cascade/);
  expect(read("supabase/schema.sql")).toContain(sql);
});

it("the Chats sheet: guest note, two-step delete and Delete all", async () => {
  useFlow.setState({ cloudUser: null });
  useChats.setState({
    chats: [
      chat("b", "Newer", "2026-11-30T10:00:00Z"),
      chat("a", "Older", "2026-11-29T10:00:00Z"),
    ],
  });
  const onOpen = jest.fn();
  await render(
    <ChatsSheet visible onClose={() => {}} onOpen={onOpen} onNew={() => {}} />,
  );
  expect(screen.getByText(new RegExp(guestChatsNote))).toBeTruthy();
  expect(screen.getByRole("button", { name: "New chat" })).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Older,/));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));

  await fireEvent.press(screen.getByLabelText("Delete Newer"));
  expect(screen.getByText("Delete this chat?")).toBeTruthy();
  expect(useChats.getState().chats).toHaveLength(2);
  await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
  expect(useChats.getState().chats.map((c) => c.title)).toEqual(["Older"]);

  await fireEvent.press(
    screen.getByRole("button", { name: "Delete all chats" }),
  );
  expect(screen.getByText("Delete all chats?")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Delete all" }));
  expect(useChats.getState().chats).toEqual([]);
});

it("shows the missing-table message in red in the Chats sheet", async () => {
  await render(
    <ChatsSheet
      visible
      onClose={() => {}}
      onOpen={() => {}}
      onNew={() => {}}
      error={cloud.chatsTableMissing}
    />,
  );
  const message = screen.getByText(cloud.chatsTableMissing);
  expect(message.props.style).toMatchObject({ color: "#B71C1C" });
});

it("hides the tab bar (and install banner) while typing in the chat on a phone", () => {
  const layout = read("src/app/(tabs)/_layout.tsx");
  expect(layout).toMatch(/typing = useChats\(\(s\) => s\.typing\)/);
  expect(layout).toMatch(/<DesktopNav \/>\s*\) : typing \? null : \(/);
  const chatScreen = read("src/app/(tabs)/chat.tsx");
  expect(chatScreen).toMatch(
    /if \(!desktop\) useChats\.setState\(\{ typing: true \}\)/,
  );
  expect(chatScreen).toMatch(
    /onBlur=\{\(\) => useChats\.setState\(\{ typing: false \}\)\}/,
  );
  // The newest message stays in view when the keyboard opens or closes.
  expect(chatScreen).toMatch(/\[typing, keyboardInset\]/);
  expect(read("src/components/Install.tsx")).toMatch(/typing \|\|/);
});

const segment: SegmentResult = {
  id: "LINDSEY ST | 05",
  road: "LINDSEY ST",
  index: 5,
  of: 8,
  lengthMi: 1,
  roadTotalMi: 8,
  wards: [7],
  wardMajority: 7,
  start: [35.2, -97.4],
  end: [35.21, -97.4],
  geometry: [
    [35.2, -97.4],
    [35.21, -97.4],
  ],
  lanes: 2,
  laneCoverage: 100,
  travelDirection: "two-way",
  rankable: true,
  source: "test",
  maxVolume: 18000,
  capacity: 17100,
  vc: 1.06,
  vcRank: 1,
  collisions: 120,
  collisionRank: 4,
  combinedScore: 5,
  combinedRank: 1,
  flags: [],
};

it("V/C view: the pill says just Over capacity; other views keep the number", async () => {
  await render(<SegmentRow segment={segment} kind="vc" />);
  expect(screen.getByText("Over capacity")).toBeTruthy();
  expect(screen.queryByText(/Over capacity ·/)).toBeNull();
  await screen.rerender(<SegmentRow segment={segment} kind="collisions" />);
  expect(screen.getByText("Over capacity · 1.06")).toBeTruthy();
});

it("the value and its label stack with a gap and their own line heights", async () => {
  for (const kind of ["vc", "collisions", "combined"] as const) {
    await render(<SegmentRow segment={segment} kind={kind} />);
    const value = screen.getByTestId("row-value");
    expect(value.props.style).toMatchObject({ gap: 5 });
    const label = screen.getByText(
      kind === "vc" ? "V/C" : kind === "collisions" ? "crashes" : "score",
    );
    expect(label.props.style).toMatchObject({ lineHeight: 14 });
  }
});

it("on the Chatbot page the install banner sits above the text box and suggestions", () => {
  const banner = read("src/components/Install.tsx");
  expect(banner).toMatch(/onChat = usePathname\(\) === "\/chat"/);
  expect(banner).toMatch(
    /bottom: tabBarHeight\(insets\.bottom\) \+ 10 \+ lift/,
  );
  expect(banner).toMatch(/bottom: 24 \+ lift/);
  expect(read("src/app/(tabs)/chat.tsx")).toMatch(
    /inputHeight: Math\.round\(e\.nativeEvent\.layout\.height\)/,
  );
});
