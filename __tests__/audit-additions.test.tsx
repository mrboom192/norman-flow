// From the full audit: the crashed-page screen, "Page not found", the
// admin-only Demo reset (this device only), Title Case Glossary headings,
// and long button labels that wrap instead of running off the screen.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { router } from "expo-router";
import { useFlow } from "../src/store/useFlow";
import { glossary, glossaryTitle } from "../src/config/glossary";
import { dialogs } from "../src/config/dialogs";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.mock("expo-router/head", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock("../src/services/cloud/session", () => ({
  checkUsername: async () => "available",
  signOut: jest.fn(async () => {}),
  deleteAccount: jest.fn(async () => {}),
}));
const mockUpsert = jest.fn();
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => ({ from: () => ({ upsert: mockUpsert, select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
}));
jest.mock("../src/components/Pegasus", () => ({ PegasusMark: () => null, PegasusGlyph: () => null }));
jest.mock("../src/services/bundledFiles", () => ({}));
jest.mock("../src/components/WalkthroughVideo", () => ({ TeamWalkthrough: () => null }));
jest.mock("../src/components/motion", () => ({
  ...jest.requireActual<object>("../src/components/motion"),
  FocusFade: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("lucide-react-native", () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }));

/* eslint-disable @typescript-eslint/no-require-imports */
const { MenuScreen } = require("../src/components/MenuScreen") as typeof import("../src/components/MenuScreen");
const { PageError, pageErrorTitle } = require("../src/components/PageError") as typeof import("../src/components/PageError");
const NotFound = (require("../src/app/+not-found") as typeof import("../src/app/+not-found")).default;
const { demoReset } = require("../src/services/demoReset") as typeof import("../src/services/demoReset");
/* eslint-enable @typescript-eslint/no-require-imports */
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

beforeEach(() => {
  jest.mocked(router.replace).mockClear();
  useFlow.setState({ cloudAvailable: true, cloudUser: null, files: [], results: null });
});

it("shows a plain error screen for a crashed page, with Try again and Go to Home", async () => {
  const retry = jest.fn(async () => {});
  await render(<PageError error={new Error("boom")} retry={retry} />);
  expect(screen.getByText(pageErrorTitle)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText("Try again")));
  expect(retry).toHaveBeenCalled();
  await act(async () => fireEvent.press(screen.getByText("Go to Home")));
  expect(router.replace).toHaveBeenCalledWith("/");
  // Exported from the root layout, so every page is covered.
  expect(read("src/app/_layout.tsx")).toMatch(/export \{ PageError as ErrorBoundary \}/);
});

it("shows Page not found for an unknown address", async () => {
  await render(<NotFound />);
  expect(screen.getByText("Page not found")).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText("Go to Home")));
  expect(router.replace).toHaveBeenCalledWith("/");
});

it("offers Demo reset to admins only, asks first, then resets this device", async () => {
  await render(<MenuScreen group="settings" />);
  expect(screen.queryByTestId("demo-reset")).toBeNull();
  useFlow.setState({
    cloudUser: { id: "a1", email: "admin@example.test", username: "admin_user", role: "admin" },
  });
  await render(<MenuScreen group="settings" />);
  expect(screen.getByTestId("demo-reset")).toBeTruthy();
  await act(async () => fireEvent.press(screen.getAllByText("Demo reset").at(-1)!));
  expect(screen.getByText(dialogs.demoReset.title)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText("Cancel")));
  expect(screen.queryByTestId("demo-reset-done")).toBeNull();
});

it("clears uploads, compare, tours, pins and settings, keeps the account and saved versions", async () => {
  const base = { source: "base" as const, name: "base.csv", type: "CSV", summary: "", data: {} as never, visible: true };
  const upload = { ...base, source: "uploaded" as const, name: "FY27.xlsx" };
  const saved = { id: "v1", name: "Before", savedAt: "", uploads: [], settings: {} as never };
  const user = { id: "a1", email: "admin@example.test", username: "admin_user", role: "admin" as const };
  useFlow.setState({
    cloudUser: user,
    savedVersions: [saved],
    files: [base, upload],
    compareMode: true,
    tourResume: { mode: "detailed", step: 4 } as never,
    homePins: [{ kind: "ward", ward: 3 }] as never,
    recentViews: ["X | 01"] as never,
    primary: "#B3261E",
    dark: true,
    font: "easyRead",
    boldText: true,
    textSize: "xlarge",
    ward: 5,
    previous: { files: [], results: null, settings: {} as never },
  });
  // restoreOfficial reruns the pipeline; stub it so this test checks the reset itself.
  const restore = jest.fn(() => useFlow.setState({ files: [base] }));
  useFlow.setState({ restoreOfficial: restore } as never);
  demoReset();
  await act(async () => new Promise((r) => setTimeout(r, 700)));
  const s = useFlow.getState();
  expect(restore).toHaveBeenCalled();
  expect(s.files.map((f) => f.name)).toEqual(["base.csv"]);
  expect([s.compareMode, s.tourResume, s.homePins, s.recentViews, s.previous]).toEqual([false, null, [], [], null]);
  expect([s.primary, s.dark, s.font, s.boldText, s.textSize, s.ward]).toEqual(["#283371", false, "default", false, null, 1]);
  expect(s.cloudUser).toEqual(user);
  expect(s.savedVersions).toEqual([saved]);
  // This device only: nothing saved to the account.
  expect(mockUpsert).not.toHaveBeenCalled();
});

it("shows Glossary terms in Title Case without changing the terms", () => {
  expect(glossaryTitle("V/C ratio")).toBe("V/C Ratio");
  expect(glossaryTitle("Map style")).toBe("Map Style");
  expect(glossaryTitle("Volume (vpd)")).toBe("Volume (vpd)");
  expect(glossaryTitle("Center turn lane / divided road / one-way")).toBe(
    "Center Turn Lane / Divided Road / One-Way",
  );
  for (const g of glossary)
    for (const word of glossaryTitle(g.term).split(/[\s/-]+/))
      if (/^[a-z]/.test(word) && !/^\(/.test(word)) expect(["of", "and", "or", "to", "per"]).toContain(word);
  expect(read("src/app/about/glossary.tsx")).toMatch(/\{glossaryTitle\(entry\.term\)\}/);
});

it("never lets a button or tour highlight grow wider than its row", () => {
  expect(read("src/components/ui.tsx")).toMatch(/maxWidth: "100%",\s*borderRadius: 999/);
  expect(read("src/components/TourSpot.tsx")).toMatch(/maxWidth: "100%"/);
  expect(read("src/services/webApp.css")).toMatch(/overflow-x: clip/);
});

it("words Add new data around the City's own files; the Excel tool is optional", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { addDataAlso, addDataSteps, addDataText } = require("../src/config/addData") as typeof import("../src/config/addData");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { importNote } = require("../src/components/OfficialNote") as typeof import("../src/components/OfficialNote");
  expect(importNote).toBe(
    "When a new year of traffic counts or crash reports comes in, add the files here. The app re-ranks every ward for you.",
  );
  expect(addDataText).toBe(
    "Choose a new year of traffic counts, a police crash export, or both, with any file name. The app reads them, matches them to each road segment and re-ranks all 8 wards.",
  );
  expect(addDataAlso).toBe(
    "Also accepts: the Norman Flow Excel tool, Colab’s norman_flow_rankings.csv, and road, ward or crash map files.",
  );
  expect(addDataSteps).toEqual([
    "Choose your new traffic counts or crash data.",
    "Check the preview: what matched, and which ranks change in each ward.",
    "Confirm to re-rank, or Cancel and nothing changes.",
  ]);
  const page = read("src/app/import.tsx");
  expect(page).toMatch(/Add your data/);
  expect(page).toMatch(/"Choose files"/);
  expect(page).toMatch(/A few taps, no manual cleanup/);
  expect(page).not.toMatch(/works too/);
  expect(page).toMatch(/Restore original rankings/);
  // Nowhere says the Excel tool must come first.
  for (const f of ["src/config/faq.ts", "src/config/appGuide.ts", "src/config/tours.ts", "src/config/glossary.ts", "src/config/excelTool.ts", "src/app/about/downloads.tsx", "src/services/files.ts", "src/components/MenuScreen.tsx", "src/components/OfficialNote.tsx", "src/analysis/chatContext.ts"]) {
    const text = read(f);
    expect([f, /after Update Rankings|Required: the Norman Flow Excel tool|Updating the rankings needs Excel|Choose the results file from the Excel tool|open the Norman Flow Excel tool and click Update Rankings/i.test(text)]).toEqual([f, false]);
  }
});
