// Optional sign-in: account versions through a fake Supabase client.
import { beforeEach, expect, it, jest } from "@jest/globals";
import type { SavedVersion } from "../src/services/savedVersions";
import { useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

// An in-memory saved_versions table, already limited to one user (as RLS does).
type Row = { id: string; name: string; saved_at: string; data: unknown };
let mockRows: Row[] = [];
let mockNextId = 1;
const mockCalls: string[] = [];
const mockClient = {
  from: () => {
    let pendingUpdate: Partial<Row> | null = null;
    let deleting = false;
    let inserted: Row | null = null;
    const chain = {
      select: () => chain,
      order: async () => ({ data: [...mockRows].reverse(), error: null }),
      insert: (row: Omit<Row, "id">) => {
        inserted = { id: `row-${mockNextId++}`, ...row };
        mockRows.push(inserted);
        mockCalls.push(`insert:${row.name}`);
        return chain;
      },
      single: async () => ({ data: inserted, error: null }),
      update: (patch: Partial<Row>) => {
        pendingUpdate = patch;
        return chain;
      },
      delete: () => {
        deleting = true;
        return chain;
      },
      eq: async (_col: string, id: string) => {
        if (pendingUpdate)
          mockRows = mockRows.map((r) =>
            r.id === id ? { ...r, ...pendingUpdate } : r,
          );
        if (deleting) mockRows = mockRows.filter((r) => r.id !== id);
        mockCalls.push(deleting ? `delete:${id}` : `update:${id}`);
        return { error: null };
      },
    };
    return chain;
  },
  rpc: async (name: string) => {
    mockCalls.push(`rpc:${name}`);
    mockRows = [];
    return { error: null };
  },
  auth: { signOut: async () => ({ error: null }) },
};
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => mockClient,
  authRedirectUrl: () => "https://example.test/menu",
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const session =
  require("../src/services/cloud/session") as typeof import("../src/services/cloud/session");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sync =
  require("../src/services/cloud/sync") as typeof import("../src/services/cloud/sync");

const local = (name: string): SavedVersion => ({
  id: `local-${name}`,
  name,
  savedAt: "2026-11-29T10:00:00.000Z",
  uploads: [],
  settings: useFlow.getState().settings,
});

beforeEach(() => {
  mockRows = [];
  mockCalls.length = 0;
  useFlow.setState({
    files: [],
    results: null,
    savedVersions: [],
    cloudVersions: [],
    cloudCopyAsked: {},
    activeVersionId: null,
    cloudUser: { id: "user-1", email: "staff@example.test" },
  });
});

it("saves, renames and deletes versions in the account", async () => {
  const saved = await session.saveToCloud("FY27 draft");
  expect(saved.id).toBe(mockRows[0].id);
  expect(useFlow.getState().cloudVersions.map((v) => v.name)).toEqual([
    "FY27 draft",
  ]);
  expect(useFlow.getState().activeVersionId).toBe(saved.id);

  await session.renameInCloud(saved.id, "FY27 final");
  expect(mockRows[0].name).toBe("FY27 final");
  expect(useFlow.getState().cloudVersions[0].name).toBe("FY27 final");

  await session.deleteFromCloud(saved.id);
  expect(mockRows).toHaveLength(0);
  expect(useFlow.getState().cloudVersions).toHaveLength(0);
  expect(useFlow.getState().activeVersionId).toBeNull();
});

it("copies this device's versions to the account once, keeping them on the device", async () => {
  useFlow.setState({ savedVersions: [local("B"), local("A")] });
  await session.copyDeviceVersionsToCloud();
  session.markCopyAsked();
  expect(mockCalls.filter((c) => c.startsWith("insert"))).toEqual([
    "insert:A",
    "insert:B",
  ]);
  expect(
    useFlow
      .getState()
      .cloudVersions.map((v) => v.name)
      .sort(),
  ).toEqual(["A", "B"]);
  expect(useFlow.getState().savedVersions).toHaveLength(2);
  expect(useFlow.getState().cloudCopyAsked["user-1"]).toBe(true);
});

it("deletes the account through delete_my_account and signs out", async () => {
  const saved = await session.saveToCloud("Mine");
  useFlow.setState({ savedVersions: [local("Device")] });
  await session.deleteAccount();
  expect(mockCalls).toContain("rpc:delete_my_account");
  expect(useFlow.getState().cloudUser).toBeNull();
  expect(useFlow.getState().cloudVersions).toHaveLength(0);
  expect(useFlow.getState().activeVersionId).not.toBe(saved.id);
  // Device versions are untouched.
  expect(useFlow.getState().savedVersions.map((v) => v.name)).toEqual([
    "Device",
  ]);
});

it("forgets the account's versions on this device after signing out", async () => {
  await session.saveToCloud("Synced");
  await session.signOut();
  expect(useFlow.getState().cloudUser).toBeNull();
  expect(useFlow.getState().cloudVersions).toEqual([]);
});

it("needs a signed-in account for account actions", async () => {
  useFlow.setState({ cloudUser: null });
  await expect(session.saveToCloud("x")).rejects.toThrow(/Sign in/);
});

it("reads magic-link tokens from a deep link and maps mockRows", () => {
  expect(
    sync.tokensFromUrl(
      "normanflow://menu#access_token=a1&refresh_token=r1&type=magiclink",
    ),
  ).toEqual({ access_token: "a1", refresh_token: "r1" });
  expect(sync.tokensFromUrl("normanflow://menu")).toBeUndefined();
  const v = sync.rowToVersion({
    id: "row-9",
    name: "FY27",
    saved_at: "2026-11-29T10:00:00Z",
    data: { uploads: [{ name: "x.csv" } as never], settings: {} as never },
  });
  expect(v).toMatchObject({
    id: "row-9",
    name: "FY27",
    savedAt: "2026-11-29T10:00:00Z",
  });
  expect(v.uploads[0].source).toBe("uploaded");
});

it("treats an unreachable Supabase as unavailable", async () => {
  const original = global.fetch;
  global.fetch = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  try {
    expect(await sync.cloudReachable("https://x.supabase.co", "key", 50)).toBe(
      false,
    );
  } finally {
    global.fetch = original;
  }
});

it("stays off without Supabase settings (no sign-in button)", async () => {
  // This test run has no EXPO_PUBLIC_SUPABASE_* variables.
  useFlow.setState({ cloudAvailable: false, cloudUser: null });
  await session.startCloud();
  expect(useFlow.getState().cloudAvailable).toBe(false);
});
