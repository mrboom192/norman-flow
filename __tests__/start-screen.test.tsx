// Every app open at its home address starts on the Presentation tour screen,
// once per open; direct links skip it.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import Start from "../src/app/start";
import { presentationTourDescription } from "../src/config/tours";
import { opensToStart, resetLaunchForTests, takeStartScreen } from "../src/services/launch";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: { dismissTo: jest.fn(), navigate: jest.fn(), push: jest.fn() },
  usePathname: () => "/start",
  useGlobalSearchParams: () => ({}),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: require("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: require("react").createContext(null),
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }),
);

beforeEach(() => {
  jest.clearAllMocks();
  resetLaunchForTests();
  useFlow.setState({ welcomeSeen: false, tour: null });
});

it("shows the title, the one line and two buttons only", async () => {
  await render(<Start />);
  expect(screen.getByText("Presentation tour")).toBeTruthy();
  expect(screen.getByText(presentationTourDescription)).toBeTruthy();
  expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
    "Start tour",
    "Go home",
  ]);
  expect(screen.queryByText(/Short tour|Detailed tour|Admin tour/)).toBeNull();
});

it("Start tour starts the Presentation tour at step 1", async () => {
  await render(<Start />);
  await fireEvent.press(screen.getByRole("button", { name: "Start tour" }));
  expect(useFlow.getState()).toMatchObject({
    welcomeSeen: true,
    tour: { mode: "presentation", step: 0 },
  });
  expect(router.dismissTo).toHaveBeenCalledWith("/");
});

it("Go home goes to Home with no tour", async () => {
  await render(<Start />);
  await fireEvent.press(screen.getByRole("button", { name: "Go home" }));
  expect(useFlow.getState()).toMatchObject({ welcomeSeen: true, tour: null });
  expect(router.dismissTo).toHaveBeenCalledWith("/");
});

it("shows once per app open, on app pages, never for direct links", () => {
  expect(takeStartScreen("/")).toBe(true);
  // Switching tabs inside the app.
  expect(takeStartScreen("/ranks")).toBe(false);
  expect(takeStartScreen("/")).toBe(false);
  resetLaunchForTests(); // a new tab, a reload or reopening the app
  expect(takeStartScreen("/")).toBe(true);
  // Reloading any app page shows it too.
  for (const path of ["/ranks", "/search", "/about/glossary", "/menu", "/section/settings"]) {
    resetLaunchForTests();
    expect([path, opensToStart(path), takeStartScreen(path)]).toEqual([path, true, true]);
  }
  // Direct links open where they point, and later navigation doesn't show it.
  for (const path of ["/landing", "/qr", "/road", "/compare", "/reset-password"]) {
    resetLaunchForTests();
    expect([path, opensToStart(path), takeStartScreen(path)]).toEqual([path, false, false]);
    expect(takeStartScreen("/")).toBe(false);
  }
});

it("shows again after Back/Forward from another site (back-forward cache)", () => {
  const { watchReopen } = require("../src/services/launch");
  expect(takeStartScreen("/ranks")).toBe(true);
  expect(takeStartScreen("/ranks")).toBe(false);
  const onOpen = jest.fn();
  // The test runner has no browser events: catch the "pageshow" listener.
  let pageshow: ((e: { persisted: boolean }) => void) | undefined;
  const w = window as unknown as Record<string, unknown>;
  const saved = [w.addEventListener, w.removeEventListener, w.location];
  w.addEventListener = (type: string, fn: typeof pageshow) => {
    if (type === "pageshow") pageshow = fn;
  };
  w.removeEventListener = () => {};
  w.location = { pathname: "/ranks" };
  const stop = watchReopen(onOpen);
  // A normal page show (not from the cache) does nothing.
  pageshow!({ persisted: false });
  expect(onOpen).not.toHaveBeenCalled();
  pageshow!({ persisted: true });
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(takeStartScreen()).toBe(true);
  expect(takeStartScreen()).toBe(false);
  stop();
  [w.addEventListener, w.removeEventListener, w.location] = saved;
});

it("the tabs open it on every app open, the install banner waits, and no stale description remains", () => {
  const tabs = readFileSync("src/app/(tabs)/_layout.tsx", "utf8");
  const gate = readFileSync("src/components/StartScreenGate.tsx", "utf8");
  expect(gate).toMatch(/takeStartScreen\(\)\) router\.push\("\/start"\)/);
  expect(gate).toMatch(/watchReopen\(/);
  expect(readFileSync("src/app/_layout.tsx", "utf8")).toMatch(/<StartScreenGate \/>/);
  expect(tabs).not.toMatch(/router\.push\("\/welcome"\)/);
  expect(readFileSync("src/components/Install.tsx", "utf8")).toMatch(/pathname === "\/start"/);
  expect(readFileSync("public/manifest.webmanifest", "utf8")).toMatch(/"start_url": "\/"/);
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f)) files.push(p);
    }
  };
  walk("src");
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    expect([f, /Follows our presentation/.test(text)]).toEqual([f, false]);
  }
  expect(presentationTourDescription).not.toMatch(/score|settings/i);
});

it("Start tour is the solid dark main button; Go home stays a text button", () => {
  const { readFileSync } = require("node:fs");
  const { join } = require("node:path");
  const page = readFileSync(join(__dirname, "../src/app/start.tsx"), "utf8");
  expect(page).toMatch(/label="Start tour"\s+solid/);
  expect(page).toMatch(/label="Go home"\s+outline[\s\S]{0,80}borderWidth: 0/);
  const { buildTheme } = require("../src/theme");
  const { appColors } = require("../src/theme/palette");
  const { contrast } = require("../src/theme/families");
  for (const [name, color] of appColors as [string, string][]) {
    const light = buildTheme(color, false, false);
    // White text on a dark fill, readable, and the fill stands out from the page.
    expect([name, light.onSolidButton]).toEqual([name, "#FFFFFF"]);
    expect([name, contrast(light.onSolidButton, light.solidButton) >= 4.5]).toEqual([name, true]);
    expect([name, contrast(light.solidButton, light.background) >= 3]).toEqual([name, true]);
    const dark = buildTheme(color, false, true);
    expect([name, contrast(dark.onSolidButton, dark.solidButton) >= 4.5]).toEqual([name, true]);
  }
});

it("opens from /landing's Explore button once per app open, and links back", async () => {
  const { requestStartScreen } = require("../src/services/launch");
  // Opened at /landing: no start screen until Explore asks for it.
  expect(takeStartScreen("/landing")).toBe(false);
  requestStartScreen();
  expect(takeStartScreen("/landing")).toBe(true);
  // Once per app open: Explore again goes straight Home.
  requestStartScreen();
  expect(takeStartScreen("/landing")).toBe(false);
  // The start screen's small link back to /landing (a push, so Back works).
  await render(<Start />);
  await fireEvent.press(screen.getByText("Back to the landing page"));
  expect(router.push).toHaveBeenCalledWith("/landing");
});

it("Explore pushes the app (Back returns to /landing) and the Menu has a way back", () => {
  const landing = readFileSync(join(__dirname, "../src/app/landing.tsx"), "utf8");
  expect(landing).toMatch(/export function openApp\(\) \{\s*requestStartScreen\(\);\s*router\.push\("\/"\);/);
  expect(landing).not.toMatch(/router\.replace\("\/"\)/);
  // Ward and Top X come back for the session; the title only while on screen.
  expect(landing).toMatch(/sessionStorage\?\.setItem\(rememberKey/);
  expect(landing).toMatch(/useState\(\(\) => remembered\(\)\.ward \?\? 1\)/);
  expect(landing).toMatch(/\{focused && \(\s*<Head>/);
  const menu = readFileSync(join(__dirname, "../src/components/MenuScreen.tsx"), "utf8");
  expect(menu).toMatch(/key: "landing",[\s\S]{0,120}section: "About",[\s\S]{0,80}title: "Landing page \(simple lists\)"[\s\S]{0,300}router\.push\("\/landing"\)/);
});
