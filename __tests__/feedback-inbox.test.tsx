// Citizen feedback and the admin inbox in the app, against a fake Supabase
// client (the database rules themselves are tested on Postgres in
// supabase-rls.test.ts). A guest sends feedback with photos; non-admins never
// load the inbox; an admin reads, marks read/unread and archives, and there
// is no way to delete feedback from the app.
import { beforeEach, expect, it, jest } from "@jest/globals";
import {
  act,
  fireEvent,
  render,
  screen,
} from "@testing-library/react-native";

/** Lets a page finish its pending loads (inside act) before a test ends. */
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
import type { ReactNode } from "react";
import * as feedbackService from "../src/services/feedback";
import {
  checkDraft,
  type Feedback,
  filterInbox,
  firstLine,
  replyLink,
  editTimeLeft,
  formatTimeLeft,
  hashEditKey,
  sendAllowed,
  sendFeedback,
} from "../src/services/feedback";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({ id: "11111111-1111-4111-8111-111111111111" }),
  useFocusEffect: (fn: () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require("react") as typeof import("react");
    useEffect(fn, [fn]);
  },
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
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
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);
jest.mock("../src/services/network", () => ({
  requireOnline: () => {},
  openExternal: () => true,
  isOnline: () => true,
}));

// The fake client: a feedback table, a photo bucket and a log of every call.
const message: Feedback = {
  id: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-12-01T15:05:00Z",
  user_id: null,
  name: "Pat",
  email: "pat@example.test",
  category: "road",
  subject: "Pothole on Lindsey",
  message: "Deep pothole by the curb.\nNear the bus stop.",
  segment_key: "LINDSEY ST | 03",
  lat: null,
  lng: null,
  status: "new",
  photo_paths: ["11111111-1111-4111-8111-111111111111/0.jpg"],
  edited_at: null,
};
const calls: { op: string; table?: string; args: unknown[] }[] = [];
let rows: Feedback[] = [];
const query = (table: string) => {
  const q = {
    select: (...args: unknown[]) => {
      calls.push({ op: "select", table, args });
      return q;
    },
    eq: () => q,
    order: () => q,
    limit: async () => ({ data: rows, error: null }),
    maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
    insert: async (values: unknown) => {
      calls.push({ op: "insert", table, args: [values] });
      return { error: null };
    },
    update: (values: unknown) => ({
      eq: async (column: string, value: unknown) => {
        calls.push({ op: "update", table, args: [values, column, value] });
        rows = rows.map((r) =>
          r.id === value ? { ...r, ...(values as Partial<Feedback>) } : r,
        );
        return { error: null };
      },
    }),
  };
  return q;
};
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => ({
    from: (table: string) => query(table),
    rpc: async (name: string, args: unknown) => {
      calls.push({ op: "rpc", table: name, args: [args] });
      return { error: null };
    },
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, _blob: unknown, opts: unknown) => {
          calls.push({ op: "upload", table: bucket, args: [path, opts] });
          return { error: null };
        },
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((p) => ({ signedUrl: `https://signed.example/${p}` })),
          error: null,
        }),
      }),
    },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: async () => {},
  }),
}));

const admin = {
  id: "a",
  email: "admin@example.test",
  username: "admin",
  role: "admin" as const,
};
beforeEach(() => {
  calls.length = 0;
  rows = [{ ...message }];
  useFlow.setState({
    cloudUser: null,
    inboxUnread: 0,
    cloudAvailable: true,
    feedbackLog: [],
    sentReports: [],
  });
});

it("a guest sends feedback with photos into its own new folder", async () => {
  const draft = {
    category: "road" as const,
    subject: " Pothole ",
    message: " Deep pothole by the curb. ",
    name: "",
    email: "",
    segmentKey: "LINDSEY ST | 03",
  };
  expect(checkDraft(draft)).toEqual({});
  const photos = [new Blob(["a"]), new Blob(["b"])];
  const sent = await sendFeedback(draft, photos, null);
  const id = sent.id;
  // A guest's report gets a random edit key kept on the device; the row
  // stores only its SHA-256 hash.
  expect(sent.key).toMatch(/^[0-9a-f]{64}$/);
  const uploads = calls.filter((c) => c.op === "upload");
  expect(uploads.map((c) => [c.table, c.args[0]])).toEqual([
    ["feedback-photos", `${id}/0.jpg`],
    ["feedback-photos", `${id}/1.jpg`],
  ]);
  expect(uploads[0].args[1]).toMatchObject({
    contentType: "image/jpeg",
    upsert: false,
  });
  const insert = calls.find((c) => c.op === "insert")!;
  expect(insert.table).toBe("feedback");
  expect(insert.args[0]).toMatchObject({
    id,
    user_id: null,
    category: "road",
    subject: "Pothole",
    message: "Deep pothole by the curb.",
    name: null,
    email: null,
    segment_key: "LINDSEY ST | 03",
    photo_paths: [`${id}/0.jpg`, `${id}/1.jpg`],
    edit_key_hash: await hashEditKey(sent.key!),
  });
  expect(JSON.stringify(insert.args[0])).not.toContain(sent.key!);
  // The sender never reads anything back.
  expect(calls.some((c) => c.op === "select")).toBe(false);
});

it("checks the form and the device's spam limit", () => {
  const base = {
    category: "other" as const,
    subject: "",
    message: "",
    name: "",
    email: "nope",
  };
  expect(checkDraft(base)).toEqual({
    message: "Write a message.",
    email: "Check the email address, or leave it blank.",
  });
  expect(checkDraft({ ...base, message: "x".repeat(2001), email: "" })).toEqual({
    message: "Keep it under 2,000 characters.",
  });
  const now = 1_000_000_000;
  expect(sendAllowed([], now)).toEqual({ ok: true });
  expect(sendAllowed([now - 10_000], now)).toEqual({
    ok: false,
    message: "Please wait 50 seconds before sending again.",
  });
  const five = [1, 2, 3, 4, 5].map((h) => now - h * 3_600_000);
  expect(sendAllowed(five, now)).toEqual({
    ok: false,
    message: "Daily limit reached on this device. Please try again tomorrow.",
  });
});

it("the form shows the emergency note and confirms without promising a reply", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: SendFeedback } = require("../src/app/feedback") as {
    default: () => ReactNode;
  };
  await render(<SendFeedback />);
  expect(
    screen.getByText(
      "This is not for emergencies. For danger on the road, call 911. For official service requests, use the City of Norman’s service request system.",
    ),
  ).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Message"), "Signal stuck on red.");
  await fireEvent.press(screen.getByText("Traffic or signals"));
  await fireEvent.press(screen.getByText("Send to the City"));
  expect(await screen.findByText("Sent to the City inbox.")).toBeTruthy();
  expect(screen.queryByText(/we will reply|we'll reply|you will hear/i)).toBeNull();
  const insert = calls.find((c) => c.op === "insert")!;
  expect(insert.args[0]).toMatchObject({
    category: "traffic",
    message: "Signal stuck on red.",
  });
  expect(useFlow.getState().feedbackLog).toHaveLength(1);
});

it.each([
  ["a guest", null],
  [
    "a signed-in non-admin",
    { id: "u", email: "u@example.test", username: "u", role: "user" as const },
  ],
] as const)("%s can't open the inbox or a message: nothing is loaded", async (_who, user) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: InboxPage } = require("../src/app/inbox/index") as {
    default: () => ReactNode;
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: MessagePage } = require("../src/app/inbox/[id]") as {
    default: () => ReactNode;
  };
  useFlow.setState({ cloudUser: user });
  await render(
    <>
      <InboxPage />
      <MessagePage />
    </>,
  );
  expect(
    screen.getAllByText("This page is for City of Norman admins."),
  ).toHaveLength(2);
  expect(calls.filter((c) => c.table === "feedback")).toEqual([]);
  expect(screen.queryByText("Pothole on Lindsey")).toBeNull();
});

it("filters and searches the inbox, and builds the reply link", () => {
  const items: Feedback[] = [
    message,
    { ...message, id: "2", status: "archived", subject: "Old" },
    { ...message, id: "3", status: "read", category: "data", subject: "Wrong count" },
  ];
  expect(filterInbox(items, "all", "").map((f) => f.id)).toEqual([message.id, "3"]);
  expect(filterInbox(items, "unread", "").map((f) => f.id)).toEqual([message.id]);
  expect(filterInbox(items, "archived", "").map((f) => f.id)).toEqual(["2"]);
  expect(filterInbox(items, "data", "").map((f) => f.id)).toEqual(["3"]);
  expect(filterInbox(items, "all", "count").map((f) => f.id)).toEqual(["3"]);
  expect(firstLine(message.message)).toBe("Deep pothole by the curb.");
  expect(replyLink(message)).toBe(
    "mailto:pat%40example.test?subject=Re%3A%20Pothole%20on%20Lindsey",
  );
  expect(replyLink({ ...message, email: null })).toBeNull();
});

it("after sending, Edit report changes the report through the edit function", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: SendFeedback } = require("../src/app/feedback") as {
    default: () => ReactNode;
  };
  await render(<SendFeedback />);
  await fireEvent.changeText(screen.getByLabelText("Message"), "Pothole.");
  await fireEvent.press(screen.getByText("Send to the City"));
  expect(await screen.findByText("Sent to the City inbox.")).toBeTruthy();
  expect(screen.getByText(/You can edit this for 20 minutes/)).toBeTruthy();
  const report = useFlow.getState().sentReports[0];
  expect(report.key).toMatch(/^[0-9a-f]{64}$/);
  await fireEvent.press(screen.getByText("Edit report"));
  expect(screen.getByText("Edit your report")).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText("Message"),
    "Pothole, now bigger.",
  );
  await fireEvent.press(screen.getByText("Data in this app"));
  await fireEvent.press(screen.getByText("Save changes"));
  expect(await screen.findByText("Changes saved.")).toBeTruthy();
  const rpc = calls.find((c) => c.op === "rpc")!;
  expect(rpc.table).toBe("edit_feedback");
  expect(rpc.args[0]).toMatchObject({
    report_id: report.id,
    edit_key: report.key,
    new_category: "data",
    new_message: "Pothole, now bigger.",
    new_photo_paths: [],
  });
  // The sender never sends a status.
  expect(Object.keys(rpc.args[0] as object)).not.toContain("status");
  expect(useFlow.getState().sentReports[0].draft.message).toBe(
    "Pothole, now bigger.",
  );
});

it("counts down 20 minutes, then can't be edited", async () => {
  const sentAt = 1_000_000_000_000;
  expect(editTimeLeft(sentAt, sentAt + 19 * 60_000)).toBe(60_000);
  expect(formatTimeLeft(editTimeLeft(sentAt, sentAt + 19 * 60_000))).toBe("1:00");
  expect(editTimeLeft(sentAt, sentAt + 21 * 60_000)).toBe(0);
  // My reports: Edit while the time lasts, then "Sent · can't be edited."
  const draft = {
    category: "road" as const,
    subject: "Old one",
    message: "x",
    name: "",
    email: "",
  };
  useFlow.setState({
    sentReports: [
      { id: "fresh", sentAt: Date.now() - 60_000, userId: null, draft: { ...draft, subject: "Fresh one" }, photoPaths: [] },
      { id: "old", sentAt: Date.now() - 21 * 60_000, userId: null, draft, photoPaths: [] },
    ],
  });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: MyReports } = require("../src/app/reports") as {
    default: () => ReactNode;
  };
  await render(<MyReports />);
  expect(screen.getByText("Fresh one")).toBeTruthy();
  expect(screen.getAllByText("Edit")).toHaveLength(1);
  expect(screen.getByText("Sent · can’t be edited.")).toBeTruthy();
});

it("shows an edited report as Edited and unread in the inbox", async () => {
  useFlow.setState({ cloudUser: admin });
  rows = [{ ...message, status: "new", edited_at: "2026-12-01T15:15:00Z" }];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: InboxPage } = require("../src/app/inbox/index") as {
    default: () => ReactNode;
  };
  const list = await render(<InboxPage />);
  expect(await screen.findByText(/· Edited/)).toBeTruthy();
  expect(
    screen.getByLabelText(/^Unread\. Pothole on Lindsey/),
  ).toBeTruthy();
  await settle();
  list.unmount();
});

// Last: this page keeps loading after the test ends (Realtime, photos).
it("an admin reads the inbox, opens a message (marks it read) and archives it", async () => {
  useFlow.setState({ cloudUser: admin });
  // The sender edited it after sending: the message page says so.
  rows = [{ ...message, edited_at: "2026-12-01T15:15:00Z" }];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: InboxPage } = require("../src/app/inbox/index") as {
    default: () => ReactNode;
  };
  const list = await render(<InboxPage />);
  expect(await screen.findByText("Pothole on Lindsey")).toBeTruthy();
  expect(screen.getByText("Deep pothole by the curb.")).toBeTruthy();
  expect(useFlow.getState().inboxUnread).toBe(1);
  await settle();
  list.unmount();

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: MessagePage } = require("../src/app/inbox/[id]") as {
    default: () => ReactNode;
  };
  await render(<MessagePage />);
  expect(
    await screen.findByText("Deep pothole by the curb.\nNear the bus stop."),
  ).toBeTruthy();
  expect(screen.getByText("Pat")).toBeTruthy();
  expect(screen.getByText(/^Edited · /)).toBeTruthy();
  const updates = () =>
    calls.filter((c) => c.op === "update").map((c) => c.args[0]);
  expect(updates()).toEqual([{ status: "read" }]);
  await fireEvent.press(await screen.findByText("Mark unread"));
  await fireEvent.press(screen.getByText("Archive"));
  expect(updates()).toEqual([
    { status: "read" },
    { status: "new" },
    { status: "archived" },
  ]);
  // Only the status ever changes, and there's no delete anywhere.
  expect(screen.queryByText(/Delete/)).toBeNull();
  expect(Object.keys(feedbackService).filter((k) => /delete|remove/i.test(k))).toEqual([]);
  expect(screen.getByText("Reply by email")).toBeTruthy();
  // Let the page finish loading its photos before the next test.
  expect(await screen.findByLabelText("Open photo 1 full screen")).toBeTruthy();
  await settle();
});
