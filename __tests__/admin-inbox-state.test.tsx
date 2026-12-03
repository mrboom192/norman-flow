// The admin Inbox with each admin's own state, against a fake Supabase
// client that keeps a separate feedback_admin_state for each admin (the
// database rules themselves are checked on Postgres in supabase-rls.test.ts:
// admins A, B and a later admin C, regular accounts and guests).
//  - Every admin sees every message; one admin's delete, archive and read
//    never change another admin's inbox; an admin added later sees all.
//  - Select, Select all, bulk Delete with Undo, Restore from Deleted.
//  - Delete messages before a date (optionally only read ones), Empty Deleted.
//  - The 30-day Deleted folder, unread counts per admin.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import {
  applyAction,
  beforeDate,
  deletedDaysLeft,
  freshState,
  gone,
  inView,
  parseDay,
  sharedNote,
  unreadIn,
  withStates,
} from "../src/analysis/inboxState";
import type { Feedback } from "../src/services/feedback";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock("../src/components/InfoPage", () => ({
  InfoPage: ({ children, title }: { children: ReactNode; title: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require("react-native") as typeof import("react-native");
    return (
      <>
        <Text>{title}</Text>
        {children}
      </>
    );
  },
  InfoSection: ({ children }: { children: ReactNode }) => children,
  Paragraph: ({ children }: { children: ReactNode }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require("react-native") as typeof import("react-native");
    return <Text>{children}</Text>;
  },
}));
jest.mock("../src/components/TourSpot", () => ({
  TourSpot: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("../src/components/Sheet", () => ({
  Sheet: ({ visible, children }: { visible: boolean; children: ReactNode }) =>
    visible ? children : null,
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }),
);
jest.mock("../src/services/network", () => ({
  requireOnline: () => {},
  openExternal: () => true,
  isOnline: () => true,
}));

const msg = (id: string, created_at: string, subject: string): Feedback => ({
  id,
  created_at,
  user_id: null,
  name: null,
  email: null,
  category: "road",
  subject,
  message: `${subject} message`,
  segment_key: null,
  lat: null,
  lng: null,
  status: "new",
  photo_paths: [],
  edited_at: null,
});
const mockMessages = [
  msg("m3", "2026-12-01T12:00:00Z", "Newest"),
  msg("m2", "2026-11-15T12:00:00Z", "Middle"),
  msg("m1", "2026-11-01T12:00:00Z", "Oldest"),
];
// Each admin's own rows, like the database (RLS: admin_id = auth.uid()).
const mockState: { byAdmin: Record<string, Record<string, unknown>[]>; deletes: number } = {
  byAdmin: {},
  deletes: 0,
};
const me = () => useFlow.getState().cloudUser?.id ?? "";
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => ({
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        in: () => q,
        order: () => q,
        range: async () => ({
          data:
            table === "feedback_admin_state"
              ? (mockState.byAdmin[me()] ?? [])
              : mockMessages,
          error: null,
        }),
        upsert: async (values: Record<string, unknown>[]) => {
          for (const v of values) {
            // The database refuses another admin's rows.
            if (v.admin_id !== me()) return { error: { message: "row-level security" } };
            const own = (mockState.byAdmin[me()] ?? []).filter(
              (x) => x.feedback_id !== v.feedback_id,
            );
            mockState.byAdmin[me()] = [...own, v];
          }
          return { error: null };
        },
        delete: () => {
          mockState.deletes++;
          return q;
        },
      };
      return q;
    },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
    rpc: async () => ({ data: true, error: null }),
    channel: () => {
      const ch = { on: () => ch, subscribe: () => ({}) };
      return ch;
    },
    removeChannel: async () => {},
  }),
}));

const adminA = { id: "a", email: "a@example.test", username: "a", role: "admin" as const };
const adminB = { id: "b", email: "b@example.test", username: "b", role: "admin" as const };
const adminC = { id: "c", email: "c@example.test", username: "c", role: "admin" as const };

const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
async function openInbox() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: InboxPage } = require("../src/app/inbox/index") as {
    default: () => ReactNode;
  };
  const view = await render(<InboxPage />);
  await settle();
  return view;
}
const unreadRows = () => screen.queryAllByLabelText(/^(Select: )?Unread\./).length;

beforeEach(() => {
  mockState.byAdmin = {};
  mockState.deletes = 0;
  useFlow.setState({ cloudUser: adminA, cloudAvailable: true, inboxUnread: 0 });
});

it("works out views, unread counts, the 30-day Deleted folder and delete-before-date", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  const items = withStates(mockMessages, [
    { ...freshState("m1"), read_at: "2026-11-02T00:00:00Z" },
    { ...freshState("m2"), deleted_at: "2026-11-30T12:00:00Z" },
  ]);
  expect(items.map((m) => inView(m.state, "inbox", now))).toEqual([true, false, true]);
  expect(unreadIn(items.map((m) => m.state), "inbox", now)).toBe(1);
  expect(deletedDaysLeft(items[1].state, now)).toBe(28);
  // After 30 days it stops showing anywhere, but the row stays.
  const later = Date.parse("2026-12-31T12:00:00Z");
  expect(inView(items[1].state, "deleted", later)).toBe(false);
  expect(gone(items[1].state, later)).toBe(true);
  // Before Nov 20: m1 and (not m2, already deleted).
  expect(beforeDate(items, parseDay("2026-11-20")!, false).map((m) => m.id)).toEqual(["m1"]);
  expect(beforeDate(items, parseDay("2026-12-02")!, true).map((m) => m.id)).toEqual(["m1"]);
  expect(parseDay("2026-02-31")).toBeNull();
  expect(applyAction(freshState("x"), "restore", "t")).toEqual(freshState("x"));
  expect(sharedNote).toBe(
    "Every admin sees every message. Read, archive, star, notes and delete are just for you.",
  );
});

it("admin A deletes and archives; admin B still has them all unread; a later admin C sees every message", async () => {
  const a = await openInbox();
  expect(unreadRows()).toBe(3);
  await fireEvent.press(screen.getByText("Select"));
  await fireEvent.press(screen.getByTestId("inbox-row-m3"));
  await fireEvent.press(screen.getByTestId("inbox-row-m2"));
  expect(screen.getByText("2 selected")).toBeTruthy();
  await fireEvent.press(screen.getByText("Delete"));
  await settle();
  expect(screen.getByText("2 messages deleted.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("inbox-row-m1"));
  await fireEvent.press(screen.getByText("Archive"));
  await settle();
  // A's inbox is empty now; only A's rows changed.
  expect(screen.queryByTestId("inbox-row-m1")).toBeNull();
  expect(Object.keys(mockState.byAdmin)).toEqual(["a"]);
  expect(mockState.deletes).toBe(0);
  await a.unmount();

  useFlow.setState({ cloudUser: adminB });
  const b = await openInbox();
  expect(unreadRows()).toBe(3);
  expect(useFlow.getState().inboxUnread).toBe(3);
  await b.unmount();

  useFlow.setState({ cloudUser: adminC });
  const c = await openInbox();
  for (const id of ["m1", "m2", "m3"]) expect(screen.getByTestId(`inbox-row-${id}`)).toBeTruthy();
  expect(unreadRows()).toBe(3);
  await c.unmount();
});

it("Undo puts a delete back; Select all and Restore bring messages back from Deleted", async () => {
  const view = await openInbox();
  await fireEvent.press(screen.getByText("Select"));
  await fireEvent.press(screen.getByText("Select all"));
  expect(screen.getByText("3 selected")).toBeTruthy();
  await fireEvent.press(screen.getByText("Delete"));
  await settle();
  expect(screen.getByText("No messages here.")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Undo"));
  await settle();
  expect(screen.getByTestId("inbox-row-m1")).toBeTruthy();
  expect(mockState.byAdmin.a.every((r) => r.deleted_at === null)).toBe(true);

  // Delete one, then restore it from Deleted.
  await fireEvent.press(screen.getByTestId("inbox-row-m2"));
  await fireEvent.press(screen.getByText("Delete"));
  await settle();
  await fireEvent.press(screen.getByLabelText(/^View: Deleted/));
  expect(screen.getByText(/30 days left/)).toBeTruthy();
  await fireEvent.press(screen.getByText("Select all"));
  await fireEvent.press(screen.getByText("Restore"));
  await settle();
  await fireEvent.press(screen.getByLabelText(/^View: Inbox/));
  expect(screen.getByTestId("inbox-row-m2")).toBeTruthy();
  await view.unmount();
});

it("deletes messages before a date from this admin's inbox only, and empties Deleted after a confirm", async () => {
  const view = await openInbox();
  await fireEvent.press(screen.getByLabelText("Inbox menu"));
  await fireEvent.changeText(screen.getByTestId("delete-before-date"), "2026-11-20");
  expect(screen.getByTestId("delete-before-count").props.children).toMatch(
    /^2 messages sent before 2026-11-20 will move to Deleted in your inbox only\. Other admins keep them\./,
  );
  // Only read ones: none are read yet.
  await fireEvent.press(screen.getByLabelText("Only messages I’ve already read"));
  expect(screen.getByTestId("delete-before-count").props.children).toMatch(/^0 messages/);
  await fireEvent.press(screen.getByLabelText("Only messages I’ve already read"));
  await fireEvent.press(screen.getByText("Delete 2 messages"));
  expect(screen.getByText("Delete 2 messages from your inbox?")).toBeTruthy();
  await fireEvent.press(screen.getByText("Delete"));
  await settle();
  expect(screen.getByTestId("inbox-row-m3")).toBeTruthy();
  expect(screen.queryByTestId("inbox-row-m1")).toBeNull();
  expect(mockState.byAdmin.a.filter((r) => r.deleted_at).map((r) => r.feedback_id).sort()).toEqual([
    "m1",
    "m2",
  ]);

  // Empty Deleted: gone from this inbox for good; the rows (and messages) stay.
  await fireEvent.press(screen.getByLabelText("Inbox menu"));
  await fireEvent.press(screen.getByText("Empty Deleted (2)"));
  expect(screen.getByText("Empty Deleted?")).toBeTruthy();
  await fireEvent.press(screen.getAllByText("Empty Deleted").at(-1)!);
  await settle();
  await fireEvent.press(screen.getByLabelText(/^View: Deleted/));
  expect(screen.getByText(/Nothing in Deleted/)).toBeTruthy();
  expect(mockState.byAdmin.a.filter((r) => r.purged_at)).toHaveLength(2);
  expect(mockState.deletes).toBe(0);
  await view.unmount();
});

it("a regular account and a guest never load the inbox or the state table", async () => {
  for (const user of [
    { id: "u", email: "u@example.test", username: "u", role: "user" as const },
    null,
  ]) {
    useFlow.setState({ cloudUser: user });
    const view = await openInbox();
    expect(screen.getByText("Admins only. This page is for City of Norman admins.")).toBeTruthy();
    expect(screen.queryByText("Select")).toBeNull();
    await view.unmount();
  }
  expect(mockState.byAdmin).toEqual({});
});
