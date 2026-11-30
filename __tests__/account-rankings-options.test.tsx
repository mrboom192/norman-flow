// Account page links from "Signed in as…", the Room to spare switch, the
// collapsible ward summary and the Welcome close button.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { router } from "expo-router";
import type { SegmentResult } from "../src/analysis/types";
import { useDeleteAccountConfirm } from "../src/components/AccountConfirm";
import { AccountPanel } from "../src/components/AccountSheets";
import { SegmentRow } from "../src/components/SegmentRow";
import { useFlow } from "../src/store/useFlow";
import { Pressable } from "react-native";
import { T } from "../src/components/ui";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() },
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock("../src/services/cloud/session", () => ({
  checkUsername: async () => "available",
  signOut: jest.fn(async () => {}),
  deleteAccount: jest.fn(async () => {}),
}));
jest.mock("../src/components/Pegasus", () => ({ PegasusMark: () => null }));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

const roomy: SegmentResult = {
  id: "MAIN ST | 03",
  road: "MAIN ST",
  index: 3,
  of: 8,
  lengthMi: 1,
  roadTotalMi: 8,
  wards: [3],
  wardMajority: 3,
  start: [35.2, -97.4],
  end: [35.21, -97.4],
  geometry: [
    [35.2, -97.4],
    [35.21, -97.4],
  ],
  lanes: 4,
  laneCoverage: 100,
  travelDirection: "two-way",
  rankable: true,
  source: "test",
  maxVolume: 20000,
  capacity: 34200,
  vc: 0.6,
  collisions: 10,
  flags: [],
};

beforeEach(() => {
  useFlow.setState({
    cloudAvailable: true,
    cloudUser: { id: "u1", email: "a@example.com", username: "chloe" },
    showStatusLabels: true,
  });
  jest.mocked(router.push).mockClear();
});

it("Menu → Account's Signed in as row opens the account page", async () => {
  await render(<AccountPanel />);
  fireEvent.press(screen.getByRole("link"));
  expect(router.push).toHaveBeenCalledWith("/account");
});

it("the account sheet's Signed in as row has a chevron and opens the page", () => {
  const sheet = read("src/components/AccountSheets.tsx");
  const row = sheet.slice(sheet.indexOf("function SignedInSheet"));
  expect(row).toMatch(/router\.push\("\/account"\)/);
  expect(row.slice(0, row.indexOf("Saved versions"))).toMatch(/ChevronRight/);
});

it("the account page changes username, email, password and name", () => {
  const page = read("src/app/account.tsx");
  for (const text of [
    "changeUsername",
    "changeEmail",
    "Change password",
    "saveProfileNames",
    "Saved versions",
    "Sign out",
  ])
    expect(page).toContain(text);
  expect(read("src/services/cloud/session.ts")).toMatch(
    /updateUser\(\s*\{ email: next \}/,
  );
});

it("Show status labels hides every status pill together", async () => {
  await render(<SegmentRow segment={roomy} />);
  expect(screen.getByText(/Room to spare/)).toBeTruthy();
  useFlow.setState({ showStatusLabels: false });
  for (const vc of [0.6, 0.87, 1.06]) {
    await screen.rerender(<SegmentRow key={vc} segment={{ ...roomy, vc }} />);
    expect(
      screen.queryByText(/Room to spare|Watch list|Over capacity/),
    ).toBeNull();
  }
});

it("saves the status labels choice; At a glance is its own page", () => {
  const store = read("src/store/useFlow.ts");
  expect(store).toMatch(/showStatusLabels: true,/);
  expect(store).toMatch(/showStatusLabels: s\.showStatusLabels/);
  const ranks = read("src/app/(tabs)/ranks.tsx");
  expect(ranks).not.toMatch(/WardSummaryCard/);
  expect(ranks).toMatch(/router\.push\("\/glance"\)/);
  expect(ranks).toMatch(/Show status labels/);
  expect(read("src/app/glance.tsx")).toMatch(/<WardSummaryCard/);
});

it("Home keeps the map, three key cards and two buttons; the data cards moved to Menu", () => {
  const home = read("src/app/(tabs)/index.tsx");
  expect(home).toMatch(/At a glance/);
  expect(home).toMatch(/More about this data/);
  expect(home).not.toMatch(/dataPages|Ask me about the data|CoverageDonut/);
  expect(read("src/app/about/data.tsx")).toMatch(/dataPages/);
  expect(read("src/app/(tabs)/menu.tsx")).toMatch(
    /router\.push\("\/about\/data"\)/,
  );
});

it("Home's map preview fits the road segments, not the ward boundaries", () => {
  expect(read("src/components/RoadMap.tsx")).toMatch(
    /if \(!preview \|\| minLat === Infinity\)\s*data\.wards/,
  );
});

it("Welcome's Close button asks first, like Skip for now", () => {
  const welcome = read("src/app/welcome.tsx");
  expect(welcome).toMatch(
    /<IconButton icon=\{X\} label="Close" onPress=\{\(\) => setSheet\("skip"\)\} \/>/,
  );
});

it("deletes the account only after Continue and the red Delete account", async () => {
  const onDelete = jest.fn();
  function Probe() {
    const confirm = useDeleteAccountConfirm(onDelete);
    return (
      <>
        <Pressable accessibilityRole="button" onPress={confirm.ask}>
          <T>Delete account</T>
        </Pressable>
        {confirm.dialog}
      </>
    );
  }
  await render(<Probe />);
  await fireEvent.press(screen.getByText("Delete account"));
  expect(
    screen.getByText("You are about to delete your account."),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(
    screen.getByText(
      "Are you sure you want to delete your account? This cannot be undone.",
    ),
  ).toBeTruthy();
  expect(onDelete).not.toHaveBeenCalled();
  const buttons = screen.getAllByRole("button", { name: "Delete account" });
  await fireEvent.press(buttons[buttons.length - 1]);
  expect(onDelete).toHaveBeenCalledTimes(1);
});

it("Cancel at either delete step deletes nothing", async () => {
  const onDelete = jest.fn();
  function Probe() {
    const confirm = useDeleteAccountConfirm(onDelete);
    return (
      <>
        <Pressable accessibilityRole="button" onPress={confirm.ask}>
          <T>Start</T>
        </Pressable>
        {confirm.dialog}
      </>
    );
  }
  await render(<Probe />);
  await fireEvent.press(screen.getByText("Start"));
  await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
  await fireEvent.press(screen.getByText("Start"));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
  expect(onDelete).not.toHaveBeenCalled();
});

it("Settings: Appearance dropdowns first, Presenting mode last; color order and Easy-read only", () => {
  const menu = read("src/app/(tabs)/menu.tsx");
  expect(menu).toMatch(/title: "Settings",\s*icon: SettingsIcon/);
  expect(menu).not.toMatch(/section: "Appearance"/);
  expect(menu).toMatch(/key: "appearance",[\s\S]*?order: 1,/);
  expect(menu).toMatch(/key: "presenting",\s*section: "Settings",\s*order: 9,/);
  expect(read("src/theme/vision.ts")).not.toMatch(
    /OpenDyslexic_|label: "Dyslexia-friendly"/,
  );
});

it("Home's map card ignores drags so the page scrolls", () => {
  expect(read("src/components/GoogleBasemap.tsx")).toMatch(
    /pointerEvents: passive \? "none" : undefined/,
  );
  expect(read("src/components/RoadMap.tsx")).toMatch(/passive=\{preview\}/);
  expect(read("src/components/MapPreviewCard.tsx")).toMatch(
    /<View style=\{\{ flex: 1 \}\} pointerEvents="none">/,
  );
});
