// Finalize data: an admin publishes their uploaded data as the official
// rankings; everyone (the app and /landing) switches to it, open apps
// included; a failed upload changes nothing; earlier versions can be made
// official again; non-admins can't publish; each of the three dialogs can be
// canceled. A fake Supabase holds the table and bucket and applies the same
// rules as supabase/migrations/20261203_official_data.sql (the real SQL is
// checked on Postgres in __tests__/supabase-rls.test.ts).
import { beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import * as XLSX from "xlsx";
import { listKinds, rankAll, rankField, wardNumbers } from "../src/analysis/landing";
import { runPipeline } from "../src/analysis/pipeline";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import { applyRawUploads } from "../src/services/rawImport";
import { combine, type DatasetFile, useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock("expo-router", () => ({
  useFocusEffect: () => {},
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.mock("../src/components/motion", () => ({
  ...jest.requireActual<object>("../src/components/motion"),
  FocusFade: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("lucide-react-native", () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }));

// ---- A fake Supabase: the official_versions table, the bucket, the two functions.
type Row = {
  id: string;
  created_at: string;
  created_by_name: string | null;
  label: string;
  summary: object;
  files: string[];
  is_current: boolean;
  is_original: boolean;
  reason?: string;
};
const originalId = "00000000-0000-4000-8000-00000000f026";
let mockRole: "admin" | "user" | "guest" = "admin";
let mockRows: Row[] = [];
let mockStorage = new Map<string, string>();
let mockFailUpload: string | null = null;
let mockRealtime: (() => void) | null = null;
const mockRpcCalls: string[] = [];
// The switch log (official_switches): admins only.
let mockSwitches: Record<string, unknown>[] = [];
// How long ago the "server" dates a new change: past the 10-minute wait by
// default, so tests can switch back and forth; 0 to test the wait itself.
let mockChangeAgeMs = 11 * 60_000;
const mockStamp = (n: number) => new Date(Date.now() - mockChangeAgeMs + n).toISOString();
// The server's 10-minute wait and reason check (the real ones are SQL, tested on Postgres).
const mockGuard = (reason: unknown) => {
  if (typeof reason !== "string" || reason.trim().length < 3) return err('Add a short reason, like "FY27 counts checked".');
  const last = [
    ...mockRows.filter((r) => !r.is_original).map((r) => ({ at: r.created_at, by: r.created_by_name })),
    ...mockSwitches.map((x) => ({ at: x.switched_at as string, by: x.switched_by_name as string })),
  ].sort((a, b) => b.at.localeCompare(a.at))[0];
  if (last && Date.now() - new Date(last.at).getTime() < 10 * 60_000) {
    const left = Math.max(1, Math.ceil((new Date(last.at).getTime() + 10 * 60_000 - Date.now()) / 60_000));
    return err(`cooldown:${last.by}|${last.at}|${left}`);
  }
  return null;
};
const err = (message: string) => ({ error: { message } });
const mockClient = {
  from: (table?: string) => {
    if (table === "official_switches") {
      const log = {
        select: () => log,
        order: () => log,
        limit: async () => ({ data: mockRole === "admin" ? [...mockSwitches].reverse() : [], error: null }),
      };
      return log;
    }
    const visible = () => mockRows.filter((r) => r.is_current || mockRole === "admin");
    let only: Row[] | null = null;
    const chain = {
      select: () => chain,
      eq: (_c: string, v: boolean) => {
        only = visible().filter((r) => r.is_current === v);
        return chain;
      },
      maybeSingle: async () => ({ data: (only ?? visible())[0] ?? null, error: null }),
      order: async () => ({
        data: [...visible()].sort((a, b) => b.created_at.localeCompare(a.created_at)),
        error: null,
      }),
    };
    return chain;
  },
  storage: {
    from: () => ({
      upload: async (path: string, body: Uint8Array) => {
        if (mockRole !== "admin") return err("new row violates row-level security policy");
        if (mockFailUpload && path.endsWith(mockFailUpload)) return err("Upload failed (network).");
        if (mockRows.some((r) => path.startsWith(`${r.id}/`))) return err("row-level security");
        mockStorage.set(path, new TextDecoder().decode(body));
        return { error: null };
      },
      download: async (path: string) => {
        const current = mockRows.find((r) => r.is_current);
        const allowed = mockRole === "admin" || (current && path.startsWith(`${current.id}/`));
        const text = mockStorage.get(path);
        if (!allowed || text === undefined) return { data: null, ...err("Object not found") };
        return { data: { text: async () => text }, error: null };
      },
      remove: async (paths: string[]) => {
        for (const p of paths) if (!mockRows.some((r) => p.startsWith(`${r.id}/`))) mockStorage.delete(p);
        return { error: null };
      },
    }),
  },
  rpc: async (name: string, args: Record<string, unknown>) => {
    mockRpcCalls.push(name);
    if (name === "publish_official_version") {
      if (mockRole !== "admin") return err("Only City admins can publish official data.");
      const blocked = mockGuard(args.p_reason);
      if (blocked) return blocked;
      const files = args.p_files as string[];
      if (files.some((f) => !mockStorage.has(f))) return err("A file is missing, so nothing was published.");
      mockRows = mockRows.map((r) => ({ ...r, is_current: false }));
      mockRows.push({
        id: args.p_id as string,
        created_at: mockStamp(mockRows.length),
        created_by_name: "admin_user",
        label: args.p_label as string,
        summary: args.p_summary as object,
        files,
        is_current: true,
        is_original: false,
        reason: (args.p_reason as string).trim(),
      });
      return { error: null };
    }
    if (name === "set_official_version") {
      if (mockRole !== "admin") return err("Only City admins can change the official version.");
      const to = mockRows.find((r) => r.id === args.p_id);
      if (!to) return err("That version doesn’t exist.");
      const from = mockRows.find((r) => r.is_current);
      if (from?.id === to.id) return err("That version is already the official one.");
      const blocked = mockGuard(args.p_reason);
      if (blocked) return blocked;
      mockRows = mockRows.map((r) => ({ ...r, is_current: r.id === args.p_id }));
      mockSwitches.push({
        switched_at: mockStamp(1000 + mockSwitches.length),
        switched_by_name: "admin_user",
        from_label: from?.label ?? null,
        to_version_id: to.id,
        to_label: to.label,
        is_revert_to_original: to.is_original,
        reason: (args.p_reason as string).trim(),
      });
      return { error: null };
    }
    return err("unknown function");
  },
  channel: () => {
    const ch = {
      on: (_e: string, _f: object, cb: () => void) => {
        mockRealtime = cb;
        return ch;
      },
      subscribe: () => ch,
    };
    return ch;
  },
  removeChannel: async () => undefined,
};
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => mockClient,
  authRedirectUrl: () => "https://example.test/menu",
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const official = require("../src/services/officialData") as typeof import("../src/services/officialData");
const { OfficialAdminSection, finalizeSteps, finalizeHint, revertSteps, switchWord, versionName } =
  require("../src/components/OfficialAdmin") as typeof import("../src/components/OfficialAdmin");
/* eslint-enable @typescript-eslint/no-require-imports */

// ---- Data: the bundled files, and an FY2027 count upload (every count 30% higher).
const root = join(__dirname, "..");
let base: DatasetFile[];
let upload: DatasetFile[];
beforeAll(async () => {
  base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: new Uint8Array(readFileSync(join(root, "assets/data/base", name))) })),
      source: "base" as const,
    })),
  );
  const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
  const rows = XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: "" });
  const bumped = rows.map((r, i) =>
    i ? r.map((v) => (typeof v === "string" ? v.replace(/(\d{1,3}(?:,\d{3})+|\d{3,})(\s*vpd)/gi, (_, n: string, u: string) => `${Math.round(Number(n.replace(/,/g, "")) * 1.3).toLocaleString("en-US")}${u}`) : v)) : r,
  );
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(bumped), "FY 2027");
  const parsed = await parseFile(
    { name: "counts 2027.xlsx", bytes: new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer) },
    {},
    undefined,
    undefined,
    { advanced: false },
  );
  upload = applyRawUploads(base, [parsed], {}).files;
});

const admin = { id: "a1", email: "admin@example.test", username: "admin_user", role: "admin" as const };
const ranksOf = (r: Results) =>
  wardNumbers.flatMap((w) => listKinds.flatMap((k) => r.wards[w][k].map((s) => `${w}|${k}|${s.id}|${s[rankField[k]]}`))).sort();
/** A device showing only the bundled data. */
function freshDevice(extra: DatasetFile[] = [], cloudUser: typeof admin | null = null) {
  const files = [...base, ...extra];
  useFlow.setState({
    hydrated: true,
    online: true,
    files,
    results: runPipeline(combine(files), useFlow.getState().settings, ""),
    officialVersion: null,
    officialToast: null,
    cloudUser,
    activeVersionId: null,
  });
}
const original: Row = {
  id: originalId,
  created_at: "2026-11-24T12:00:00.000Z",
  created_by_name: null,
  label: "Original FY26 data",
  summary: {},
  files: [],
  is_current: true,
  is_original: true,
};
beforeEach(() => {
  mockRole = "admin";
  mockRows = [{ ...original }];
  mockChangeAgeMs = 11 * 60_000;
  mockStorage = new Map();
  mockFailUpload = null;
  mockRealtime = null;
  mockRpcCalls.length = 0;
  mockSwitches = [];
});

it("a non-admin can't finalize: no controls, and the server refuses a direct call", async () => {
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), { ...admin, role: undefined } as never);
  await render(<OfficialAdminSection />);
  expect(screen.queryByTestId("official-admin")).toBeNull();
  expect(screen.queryByText("Finalize data")).toBeNull();
  // Directly, as a signed-in user: refused, and nothing is left behind.
  mockRole = "user";
  const plan = official.planFinalize(useFlow.getState().files)!;
  await expect(official.finalizeData(plan, "FY27 counts checked")).rejects.toThrow(/Nothing was published/);
  expect(mockRows).toEqual([original]);
  expect(mockStorage.size).toBe(0);
});

it("finalizing publishes the admin's rankings, and a guest's app and /landing switch to them", async () => {
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  const adminRanks = ranksOf(useFlow.getState().results!);
  const plan = official.planFinalize(useFlow.getState().files)!;
  expect(plan.label).toBe("FY2027 counts");
  expect(plan.summary).toMatchObject({ years: "FY19, FY21, FY23, FY25, FY26, FY27", segments: 383 });
  expect(Object.keys(plan.summary.rankChanges)).toHaveLength(8);
  await official.finalizeData(plan, "FY27 counts checked");
  expect(mockRows.find((r) => r.is_current)?.label).toBe("FY2027 counts");
  expect([...mockStorage.keys()].sort()).toEqual([`${plan.id}/dataset.json`, `${plan.id}/landing.json`]);
  // The admin's device: now on the official data, with no uploads of its own.
  const after = useFlow.getState();
  expect(after.officialVersion?.id).toBe(plan.id);
  expect(after.files.some((f) => f.source === "uploaded")).toBe(false);
  expect(ranksOf(after.results!)).toEqual(adminRanks);

  // A guest who only had the bundled FY26 data.
  mockRole = "guest";
  freshDevice();
  const before = ranksOf(useFlow.getState().results!);
  expect(await official.checkOfficial()).toBe(true);
  const guest = useFlow.getState();
  expect(guest.officialVersion?.label).toBe("FY2027 counts");
  expect(ranksOf(guest.results!)).toEqual(adminRanks);
  expect(ranksOf(guest.results!)).not.toEqual(before);
  expect(guest.officialToast).toBe("New official data published: FY2027 counts. Rankings updated.");
  // Checking again changes nothing.
  expect(await official.checkOfficial()).toBe(false);
  // /landing: the same 24 lists.
  const landing = await official.fetchOfficialLanding();
  if (!landing || landing === "original") throw new Error("no landing data");
  const lists = rankAll(landing.segments);
  expect(
    wardNumbers.flatMap((w) => listKinds.flatMap((k) => lists[w][k].map((s) => `${w}|${k}|${s.id}|${s[rankField[k]]}`))).sort(),
  ).toEqual(adminRanks);
});

it("a failed upload changes nothing, for the admin or anyone else", async () => {
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  const beforeState = useFlow.getState();
  mockFailUpload = "landing.json";
  const plan = official.planFinalize(beforeState.files)!;
  await expect(official.finalizeData(plan, "FY27 counts checked")).rejects.toThrow(/Nothing was published: Upload failed/);
  expect(mockRpcCalls).toEqual([]);
  expect(mockRows).toEqual([original]);
  expect(mockStorage.size).toBe(0); // the dataset that did upload was removed
  const now = useFlow.getState();
  expect(now.files).toBe(beforeState.files);
  expect(now.results).toBe(beforeState.results);
  expect(now.officialVersion).toBeNull();
  // A download that fails keeps the last good version too.
  mockRole = "guest";
  freshDevice();
  mockRows = [{ ...original, is_current: false }, { ...original, id: "v-bad", is_original: false, label: "Broken", files: ["v-bad/dataset.json"] }];
  mockRows[1].is_current = true;
  const results = useFlow.getState().results;
  expect(await official.checkOfficial()).toBe(false);
  expect(useFlow.getState().results).toBe(results);
});

it("makes an earlier version official again, back to the original FY26 data", async () => {
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  const bundledRanks = ranksOf(runPipeline(combine(base), useFlow.getState().settings, ""));
  const plan = official.planFinalize(useFlow.getState().files)!;
  await official.finalizeData(plan, "FY27 counts checked");
  await official.makeOfficial(originalId, "Reverting a mistake");
  expect(mockRows.find((r) => r.is_current)?.id).toBe(originalId);
  expect(useFlow.getState().officialToast).toBe("Rankings updated to: Original FY26 data");
  expect(useFlow.getState().files.some((f) => f.source === "official")).toBe(false);
  expect(ranksOf(useFlow.getState().results!)).toEqual(bundledRanks);
  // And forward again.
  await official.makeOfficial(plan.id, "FY27 again");
  expect(useFlow.getState().officialVersion?.id).toBe(plan.id);
  // The list shows every version, the original kept.
  const versions = await official.listOfficialVersions();
  expect(versions.map((v) => v.label)).toEqual(["FY2027 counts", "Original FY26 data"]);
  // Non-admins can't.
  mockRole = "user";
  await expect(official.makeOfficial(originalId, "Reverting a mistake")).rejects.toThrow(/Only City admins/);
});

it("an open app switches over when a version is published", async () => {
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  const plan = official.planFinalize(useFlow.getState().files)!;
  // A guest's app, open on the bundled data and watching.
  mockRole = "guest";
  freshDevice();
  const stop = official.watchOfficial();
  expect(mockRealtime).not.toBeNull();
  // Meanwhile an admin publishes (straight into the fake server).
  mockRole = "admin";
  const dataset = { marker: "norman-flow-official-data", format: 1, id: plan.id, label: plan.label, publishedAt: plan.publishedAt, files: plan.files };
  mockStorage.set(`${plan.id}/dataset.json`, JSON.stringify(dataset));
  mockStorage.set(`${plan.id}/landing.json`, JSON.stringify({ id: plan.id, segments: plan.landing }));
  await mockClient.rpc("publish_official_version", { p_id: plan.id, p_label: plan.label, p_summary: {}, p_files: [`${plan.id}/dataset.json`, `${plan.id}/landing.json`], p_reason: "Testing" });
  mockRole = "guest";
  await act(async () => {
    mockRealtime!();
    await new Promise((r) => setTimeout(r, 50));
  });
  expect(useFlow.getState().officialVersion?.id).toBe(plan.id);
  expect(useFlow.getState().officialToast).toBe("New official data published: FY2027 counts. Rankings updated.");
  stop();
});

it("asks three times, each with Cancel, and needs FINALIZE typed", async () => {
  // No uploads: the button is off, with the hint.
  freshDevice([], admin);
  const view = await render(<OfficialAdminSection />);
  expect(screen.getByTestId("finalize-hint")).toHaveTextContent(finalizeHint);
  await view.unmount();

  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  await render(<OfficialAdminSection />);
  const open = () => act(async () => fireEvent.press(screen.getAllByRole("button", { name: "Finalize data" })[0]));
  const press = (label: string) => act(async () => fireEvent.press(screen.getAllByText(label).at(-1)!));
  // 1st dialog: Cancel.
  await open();
  expect(screen.getByText(finalizeSteps[0].title)).toBeTruthy();
  await press("Cancel");
  expect(screen.queryByText(finalizeSteps[0].title)).toBeNull();
  // 2nd: Cancel.
  await open();
  await press("Continue");
  expect(screen.getByText(finalizeSteps[1].title)).toBeTruthy();
  await press("Cancel");
  expect(screen.queryByText(finalizeSteps[1].title)).toBeNull();
  // 3rd: the summary; Finalize needs the word; Cancel.
  await open();
  await press("Continue");
  await press("Continue");
  expect(screen.getByText(finalizeSteps[2].title)).toBeTruthy();
  expect(screen.getByTestId("finalize-summary")).toHaveTextContent(/Years included: FY19, FY21, FY23, FY25, FY26, FY27/);
  expect(screen.getByTestId("finalize-summary")).toHaveTextContent(/Keep the Excel tool in step/);
  const finalizeButton = () => screen.getAllByRole("button", { name: "Finalize data" }).at(-1)!;
  expect(finalizeButton().props.accessibilityState?.disabled).toBe(true);
  await act(async () => fireEvent.changeText(screen.getByTestId("finalize-word"), "finalize"));
  expect(finalizeButton().props.accessibilityState?.disabled).toBe(true);
  await act(async () => fireEvent.changeText(screen.getByTestId("finalize-word"), "FINALIZE"));
  // Still off until there's a short reason.
  expect(finalizeButton().props.accessibilityState?.disabled).toBe(true);
  await act(async () => fireEvent.changeText(screen.getByTestId("finalize-reason"), "ok"));
  expect(finalizeButton().props.accessibilityState?.disabled).toBe(true);
  await act(async () => fireEvent.changeText(screen.getByTestId("finalize-reason"), "FY27 counts checked"));
  expect(finalizeButton().props.accessibilityState?.disabled).toBe(false);
  await press("Cancel");
  expect(screen.queryByText(finalizeSteps[2].title)).toBeNull();
  expect(mockRpcCalls).toEqual([]);
  expect(mockRows).toEqual([original]);
});

it("stays off when the upload is the same as the official data", async () => {
  const same = base.find((f) => f.data.summaries)!;
  freshDevice([{ ...same, source: "uploaded", name: "same.csv" }], admin);
  await render(<OfficialAdminSection />);
  expect(screen.getByTestId("finalize-hint")).toHaveTextContent(finalizeHint);
  expect(screen.getAllByRole("button", { name: "Finalize data" })[0].props.accessibilityState?.disabled).toBe(true);
});

it("the year selector reverts everyone to FY26 in four steps with Cancel first and REVERT typed exactly; nothing is deleted", async () => {
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  const bundledRanks = ranksOf(runPipeline(combine(base), useFlow.getState().settings, ""));
  const plan = official.planFinalize(useFlow.getState().files)!;
  await official.finalizeData(plan, "FY27 counts checked");
  const fy27Ranks = ranksOf(useFlow.getState().results!);
  await render(<OfficialAdminSection />);
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  const press = (label: string) => act(async () => fireEvent.press(screen.getAllByText(label).at(-1)!));
  // The year selector: pick FY26 (original), then Make FY26 (original) official for everyone.
  expect(screen.getByTestId("official-year")).toHaveTextContent(/FY27\s+·\s+Current/);
  await act(async () => fireEvent.press(screen.getByTestId("official-year")));
  expect(screen.getByTestId(`official-year-${plan.id}`)).toHaveTextContent(/FY27/);
  await act(async () => fireEvent.press(screen.getByTestId(`official-year-${originalId}`)));
  expect(screen.getByTestId("official-year")).toHaveTextContent(/FY26 \(original\)$/);
  const revert = () =>
    act(async () => fireEvent.press(screen.getByRole("button", { name: "Make FY26 (original) official for everyone" })));

  // Step 1 shows both versions; Cancel stops it.
  await revert();
  expect(screen.getByText(revertSteps.one)).toBeTruthy();
  expect(screen.getByText(/Official now: FY27, FY2027 counts \(published .* by admin_user\)\./)).toBeTruthy();
  expect(screen.getByText(/Switching everyone to: FY26 \(original\), Original FY26 data \(bundled with the app\)\./)).toBeTruthy();
  await press("Cancel");
  expect(screen.queryByText(revertSteps.one)).toBeNull();
  // Step 2: the summary, current → reverted; Cancel stops it.
  await revert();
  await press("Continue");
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  expect(screen.getByText(revertSteps.two)).toBeTruthy();
  expect(screen.getByTestId("switch-summary")).toHaveTextContent(/Years included: FY19, FY21, FY23, FY25, FY26/);
  expect(screen.getByTestId("switch-summary")).toHaveTextContent(/383 segments/);
  expect(screen.getByTestId("switch-summary")).toHaveTextContent(/Ranks that change, by ward: Ward 1/);
  await press("Cancel");
  // Steps 3 and 4.
  await revert();
  await press("Continue");
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  await press("Continue");
  expect(screen.getByText(revertSteps.threeBody)).toBeTruthy();
  await press("Continue");
  expect(screen.getByText(revertSteps.four("REVERT"))).toBeTruthy();
  const go = () => screen.getAllByRole("button", { name: "Revert everyone" }).at(-1)!;
  // Cancel is listed first (the default), and the button waits for REVERT exactly.
  expect(screen.getAllByTestId("dialog-cancel").length).toBeGreaterThan(0);
  for (const typed of ["", "revert", "REVERT ", "REVERTED"]) {
    await act(async () => fireEvent.changeText(screen.getByTestId("revert-word"), typed));
    expect(go().props.accessibilityState?.disabled).toBe(true);
  }
  expect(mockRpcCalls.filter((c) => c === "set_official_version")).toEqual([]);
  await act(async () => fireEvent.changeText(screen.getByTestId("revert-word"), "REVERT"));
  expect(go().props.accessibilityState?.disabled).toBe(true);
  await act(async () => fireEvent.changeText(screen.getByTestId("switch-reason"), "Reverting a mistake"));
  expect(go().props.accessibilityState?.disabled).toBe(false);
  await act(async () => {
    fireEvent.press(go());
    await new Promise((r) => setTimeout(r, 50));
  });
  // Everyone's on the original again; this device too, with the toast.
  expect(mockRows.find((r) => r.is_current)?.id).toBe(originalId);
  expect(ranksOf(useFlow.getState().results!)).toEqual(bundledRanks);
  expect(useFlow.getState().officialToast).toBe("Rankings updated to: Original FY26 data");
  // Recorded, and nothing deleted: FY2027 is still listed.
  expect(screen.getByTestId("official-switches")).toHaveTextContent(/Reverted to Original FY26 data by admin_user on .* · “Reverting a mistake”/);
  expect(screen.getByTestId(`official-reason-${plan.id}`)).toHaveTextContent("Reason: “FY27 counts checked”");
  expect(mockRows.map((r) => r.label).sort()).toEqual(["FY2027 counts", "Original FY26 data"]);

  // Another phone that was on FY2027 switches back, and /landing too.
  mockRole = "guest";
  freshDevice();
  useFlow.setState({ officialVersion: { id: plan.id, label: plan.label, publishedAt: plan.publishedAt } });
  expect(await official.checkOfficial()).toBe(true);
  expect(useFlow.getState().officialToast).toBe("Rankings updated to: Original FY26 data");
  expect(ranksOf(useFlow.getState().results!)).toEqual(bundledRanks);
  expect(await official.fetchOfficialLanding()).toBe("original");

  // FY2027 can be made official again (same four steps), then back to FY26.
  mockRole = "admin";
  freshDevice([], admin);
  useFlow.setState({ officialVersion: { id: originalId, label: "Original FY26 data", publishedAt: original.created_at, isOriginal: true } });
  const view = await render(<OfficialAdminSection />);
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  // Going forward to the newer FY27 is confirmed with CONFIRM.
  await act(async () => fireEvent.press(screen.getByTestId("official-year")));
  await act(async () => fireEvent.press(screen.getByTestId(`official-year-${plan.id}`)));
  await act(async () => fireEvent.press(screen.getByRole("button", { name: "Make FY27 official for everyone" })));
  await press("Continue");
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  await press("Continue");
  await press("Continue");
  expect(screen.getByText(revertSteps.four("CONFIRM"))).toBeTruthy();
  await act(async () => fireEvent.changeText(screen.getAllByTestId("revert-word").at(-1)!, "REVERT"));
  expect(screen.getAllByRole("button", { name: "Make official for everyone" }).at(-1)!.props.accessibilityState?.disabled).toBe(true);
  await act(async () => fireEvent.changeText(screen.getAllByTestId("revert-word").at(-1)!, "CONFIRM"));
  await act(async () => fireEvent.changeText(screen.getAllByTestId("switch-reason").at(-1)!, "FY27 counts checked again"));
  await act(async () => {
    fireEvent.press(screen.getAllByRole("button", { name: "Make official for everyone" }).at(-1)!);
    await new Promise((r) => setTimeout(r, 50));
  });
  expect(mockRows.find((r) => r.is_current)?.id).toBe(plan.id);
  expect(ranksOf(useFlow.getState().results!)).toEqual(fy27Ranks);
  await official.makeOfficial(originalId, "Reverting a mistake");
  expect(mockRows.find((r) => r.is_current)?.id).toBe(originalId);
  await view.unmount();
});

it("a regular account and a guest see no year selector and can't switch", async () => {
  for (const user of [{ ...admin, role: "user" as const }, null]) {
    mockRole = user ? "user" : "guest";
    freshDevice([], user as never);
    const view = await render(<OfficialAdminSection />);
    expect(screen.queryByTestId("official-year")).toBeNull();
    expect(screen.queryByText(/official for everyone/)).toBeNull();
    await view.unmount();
    await expect(official.makeOfficial(originalId, "Reverting a mistake")).rejects.toThrow(/Nothing was changed/);
  }
  expect(await official.listOfficialSwitches()).toEqual([]);
});

it("names versions by year and picks REVERT going back, CONFIRM going forward", () => {
  const orig = { label: "Original FY26 data", is_original: true, created_at: "2026-11-24T00:00:00Z" };
  const fy27 = { label: "FY2027 counts + 2027 crashes", is_original: false, created_at: "2027-08-01T00:00:00Z" };
  const fy28 = { label: "FY2028 counts", is_original: false, created_at: "2028-08-01T00:00:00Z" };
  expect([orig, fy27, fy28].map(versionName)).toEqual(["FY26 (original)", "FY27", "FY28"]);
  expect(switchWord(orig, fy27)).toBe("REVERT");
  expect(switchWord(fy27, fy28)).toBe("REVERT");
  expect(switchWord(fy28, fy27)).toBe("CONFIRM");
  expect(switchWord(fy27, orig)).toBe("CONFIRM");
});

it("after FY27 is finalized, Restore goes back to FY27 (not FY26) and is named for it", async () => {
  const { restoreLabel } = require("../src/services/dataset") as typeof import("../src/services/dataset");
  freshDevice([], admin);
  expect(restoreLabel(useFlow.getState().files)).toBe("Restore official rankings (FY26)");
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  const plan = official.planFinalize(useFlow.getState().files)!;
  await official.finalizeData(plan, "FY27 counts checked");
  const fy27Ranks = ranksOf(useFlow.getState().results!);
  expect(restoreLabel(useFlow.getState().files)).toBe("Restore official rankings (FY27)");
  // A personal upload on top, then Restore: back to FY27.
  const extra = upload.map((f) => ({ ...f, source: "uploaded" as const, name: `extra-${f.name}` }));
  useFlow.setState({ files: [...useFlow.getState().files, ...extra] });
  useFlow.getState().restoreOfficial();
  expect(useFlow.getState().files.some((f) => f.source === "uploaded")).toBe(false);
  expect(useFlow.getState().officialVersion?.id).toBe(plan.id);
  expect(ranksOf(useFlow.getState().results!)).toEqual(fy27Ranks);
  // On FY27 with nothing else: Restore says you're already there.
  const { differsFromOriginal } = require("../src/store/useFlow") as typeof import("../src/store/useFlow");
  expect(differsFromOriginal(useFlow.getState())).toBe(false);
  const { restoreText } = require("../src/config/dialogs") as typeof import("../src/config/dialogs");
  expect(restoreText("FY27").alreadyOriginal).toBe("You’re already on the official FY27 rankings.");
});

it("reads the server's wait message and works out the wait from the history", () => {
  const at = "2026-12-03T15:04:00Z";
  const text = official.cooldownText(`cooldown:chloe|${at}|7`)!;
  expect(text).toMatch(/^The official rankings were just changed by chloe at \d{1,2}:\d{2} [AP]M\. You can change them again in 7 minutes\.$/);
  expect(official.cooldownText("cooldown:chloe|" + at + "|1")).toMatch(/again in 1 minute\.$/);
  expect(official.cooldownText("something else")).toBeNull();
  const now = new Date(at).getTime() + 3 * 60_000;
  const wait = official.activeCooldown([{ created_at: at, created_by_name: "chloe", is_original: false }], [], now)!;
  expect(wait.minutes).toBe(7);
  expect(wait.by).toBe("chloe");
  // The bundled original never counts, and the wait ends after 10 minutes.
  expect(official.activeCooldown([{ created_at: at, created_by_name: null, is_original: true }], [], now)).toBeNull();
  expect(official.activeCooldown([{ created_at: at, created_by_name: "chloe", is_original: false }], [], now + 8 * 60_000)).toBeNull();
  // A switch counts too, and the newest change wins.
  const sw = { switched_at: "2026-12-03T15:06:00Z", switched_by_name: "nicole" };
  expect(official.activeCooldown([{ created_at: at, created_by_name: "chloe", is_original: false }], [sw], now)!.by).toBe("nicole");
  expect(official.reasonOk("ok")).toBe(false);
  expect(official.reasonOk("  FY27 counts checked ")).toBe(true);
  expect(official.reasonOk("x".repeat(201))).toBe(false);
});

it("needs a reason, and waits 10 minutes after any change (shown, buttons off)", async () => {
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const })), admin);
  const plan = official.planFinalize(useFlow.getState().files)!;
  await expect(official.finalizeData(plan, " ")).rejects.toThrow(/reason/);
  await expect(official.makeOfficial(originalId, "")).rejects.toThrow(/reason/);
  expect(mockRpcCalls).toEqual([]);
  // A change dated now: the server refuses the next one, with who and how long.
  mockChangeAgeMs = 0;
  await official.finalizeData(plan, "FY27 counts checked");
  await expect(official.makeOfficial(originalId, "Reverting a mistake")).rejects.toThrow(
    /Nothing was changed: The official rankings were just changed by admin_user at .*\. You can change them again in 10 minutes\./,
  );
  expect(mockRows.find((r) => r.is_current)?.id).toBe(plan.id);
  // The Account page says so and turns Finalize and the year switch off.
  freshDevice(upload.map((f) => ({ ...f, source: "uploaded" as const, name: `more-${f.name}` })), admin);
  const view = await render(<OfficialAdminSection />);
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  expect(screen.getByTestId("official-cooldown")).toHaveTextContent(
    /The official rankings were just changed by admin_user at .*\. You can change them again in 10 minutes\./,
  );
  expect(screen.getAllByRole("button", { name: "Finalize data" })[0].props.accessibilityState?.disabled).toBe(true);
  await act(async () => fireEvent.press(screen.getByTestId("official-year")));
  await act(async () => fireEvent.press(screen.getByTestId(`official-year-${originalId}`)));
  expect(
    screen.getByRole("button", { name: "Make FY26 (original) official for everyone" }).props.accessibilityState?.disabled,
  ).toBe(true);
  await view.unmount();
});
