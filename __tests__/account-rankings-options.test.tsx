// Account page links from "Signed in as…", the Room to spare switch, the
// collapsible ward summary and the Welcome close button.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { router } from "expo-router";
import type { SegmentResult } from "../src/analysis/types";
import { AccountPanel } from "../src/components/AccountSheets";
import { SegmentRow } from "../src/components/SegmentRow";
import { useFlow } from "../src/store/useFlow";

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
