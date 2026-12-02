// The inbox, a message and "My reports" still load when the database is
// missing columns from a later migration (edited_at before
// 20261202_feedback_edits.sql): the read is retried without them. If it
// still fails, admins see the database's reason.
import { beforeEach, expect, it, jest } from "@jest/globals";

type Result = { data: unknown; error: { code?: string; message?: string } | null };
let tables: { hasEditedAt: boolean; broken?: boolean };
const selects: string[] = [];
const row = {
  id: "a",
  created_at: "2026-12-01T10:00:00Z",
  user_id: null,
  name: null,
  email: null,
  category: "road",
  subject: "Pothole",
  message: "On Main St",
  segment_key: null,
  lat: null,
  lng: null,
  status: "new",
  photo_paths: [],
};

function mockQuery(columns: string) {
  selects.push(columns);
  const result = (): Result => {
    if (tables.broken)
      return { data: null, error: { code: "42501", message: "permission denied for table feedback" } };
    if (!tables.hasEditedAt && columns.includes("edited_at"))
      return {
        data: null,
        error: { code: "42703", message: "column feedback.edited_at does not exist" },
      };
    return {
      data: [tables.hasEditedAt ? { ...row, edited_at: "2026-12-01T10:05:00Z" } : row],
      error: null,
    };
  };
  const chain = {
    eq: () => chain,
    order: () => chain,
    limit: () => chain,
    range: () => chain,
    maybeSingle: () => {
      const r = result();
      return Promise.resolve({ ...r, data: Array.isArray(r.data) ? r.data[0] : r.data });
    },
    then: (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) =>
      Promise.resolve(result()).then(ok, bad),
  };
  return chain;
}

jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => ({ from: () => ({ select: mockQuery }) }),
}));

// eslint-disable-next-line import/first
import {
  FeedbackLoadError,
  getFeedback,
  listFeedback,
  loadErrorParts,
  myReports,
  setupIncomplete,
} from "../src/services/feedback";

beforeEach(() => {
  selects.length = 0;
});

it("loads the inbox, a message and My reports without edited_at on an older database", async () => {
  tables = { hasEditedAt: false };
  const inbox = await listFeedback();
  expect(inbox).toHaveLength(1);
  expect(inbox[0].edited_at).toBeNull();
  expect(selects).toHaveLength(2);
  expect(selects[1]).not.toContain("edited_at");
  expect((await getFeedback("a"))?.subject).toBe("Pothole");
  expect((await myReports("u"))[0].edited_at).toBeNull();
});

it("asks once and keeps edited_at when the latest SQL has been run", async () => {
  tables = { hasEditedAt: true };
  const inbox = await listFeedback();
  expect(selects).toHaveLength(1);
  expect(inbox[0].edited_at).toBe("2026-12-01T10:05:00Z");
});

it("gives admins the database's reason when the read still fails", async () => {
  tables = { hasEditedAt: true, broken: true };
  const error = await listFeedback().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(FeedbackLoadError);
  expect(loadErrorParts(error)).toEqual({
    message: "Couldn’t load the inbox.",
    detail: "permission denied for table feedback",
  });
  expect(setupIncomplete).toBe(
    "Database setup incomplete: run the latest SQL in supabase/migrations",
  );
});
