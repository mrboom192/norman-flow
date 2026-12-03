// The Menu as one list (no accordions): quick tiles, who's signed in, one
// row per group opening its own page, and Sign out at the bottom. The Update
// data page's three groups, and the Account page's order.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { router } from "expo-router";
import { menuGroups, updateGroups } from "../src/config/menuGroups";
import { tourSteps } from "../src/config/tours";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({}),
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
jest.mock("../src/services/bundledFiles", () => ({}));
jest.mock("../src/components/WalkthroughVideo", () => ({
  TeamWalkthrough: () => null,
}));
jest.mock("../src/components/motion", () => ({
  ...jest.requireActual<object>("../src/components/motion"),
  FocusFade: ({ children }: { children: ReactNode }) => children,
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { MenuScreen } =
  require("../src/components/MenuScreen") as typeof import("../src/components/MenuScreen");
const read = (path: string) =>
  readFileSync(join(__dirname, "..", path), "utf8");

beforeEach(() => {
  jest.mocked(router.push).mockClear();
  useFlow.setState({
    cloudAvailable: true,
    cloudUser: null,
    dark: false,
    tourResume: null,
  });
});

it("lists the groups in order, each with its “•” summary", () => {
  expect(menuGroups.map((g) => [g.title, g.summary])).toEqual([
    ["Inbox", "Feedback sent to the City"],
    ["Findings", "Key findings • Watch list • Year by year"],
    ["How it works", "How a score is calculated • Glossary"],
    ["Crashes", "Crash data • Crash reasons • When and where crashes happen"],
    ["Data", "Data in this analysis • Sources • City maps"],
    ["Update data", "Add new data • Saved versions • Restore"],
    ["Our ideas: improving the data", "A few points on better data behind the lists"],
    ["Send feedback to the City", "A road problem, a signal or this app’s data"],
    ["My reports", "Feedback you sent · edit for 20 minutes"],
    ["Settings", "App color • Font • Text size"],
    ["Help", "Tours • Chatbot tips"],
    ["About", "Team • Version • Landing page"],
    ["Account", "Username • Name • Password"],
  ]);
  expect(updateGroups).toEqual(["Update", "Saved versions", "Start over"]);
});

it("shows tiles, the guest line, one list of rows, and Sign in; no accordions", async () => {
  await render(<MenuScreen />);
  expect(screen.getByLabelText("Search the menu")).toBeTruthy();
  for (const tile of ["Dark mode, Off", "Tours, Choose a tour"])
    expect(screen.getByLabelText(tile)).toBeTruthy();
  expect(screen.queryByLabelText(/Presenting/)).toBeNull();
  // The guest line and the bottom pill both say Sign in.
  expect(screen.getByText(/Using as a guest/)).toBeTruthy();
  // The header's account button and the bottom pill.
  expect(screen.getAllByRole("button", { name: "Sign in" })).toHaveLength(2);
  for (const g of menuGroups)
    if (g.adminOnly || g.id === "reports")
      // The inbox is hidden completely for anyone who isn't a City admin;
      // My reports shows once signed in or after this device sent one.
      expect(screen.queryByLabelText(`${g.title}, ${g.summary}`)).toBeNull();
    else expect(screen.getByLabelText(`${g.title}, ${g.summary}`)).toBeTruthy();
  // No collapsible group headers any more.
  expect(read("src/components/MenuScreen.tsx")).not.toMatch(
    /SectionToggle|Collapsible|useSectionOpen/,
  );
});

it("tiles switch Dark mode and open the tours", async () => {
  await render(<MenuScreen />);
  await fireEvent.press(screen.getByLabelText("Dark mode, Off"));
  expect(useFlow.getState().dark).toBe(true);
  expect(screen.getByLabelText("Dark mode, On")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Tours, Choose a tour"));
  expect(router.push).toHaveBeenCalledWith("/welcome");
});

it("rows open their own pages; Recommendations and Account open directly", async () => {
  await render(<MenuScreen />);
  await fireEvent.press(
    screen.getByLabelText(
      "Crashes, Crash data • Crash reasons • When and where crashes happen",
    ),
  );
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: "/section/[group]",
    params: { group: "crashes" },
  });
  await fireEvent.press(
    screen.getByLabelText("Our ideas: improving the data, A few points on better data behind the lists"),
  );
  expect(router.push).toHaveBeenLastCalledWith("/about/recommendations");
  await fireEvent.press(
    screen.getByLabelText("Account, Username • Name • Password"),
  );
  expect(router.push).toHaveBeenLastCalledWith("/account");
});

it("signed in: “Signed in as …” opens Account, and Sign out is at the bottom", async () => {
  useFlow.setState({
    cloudUser: { id: "u1", email: "a@example.test", username: "halazxia" },
  });
  await render(<MenuScreen />);
  expect(screen.getByText("halazxia")).toBeTruthy();
  await fireEvent.press(screen.getByRole("link", { name: /Signed in as/ }));
  expect(router.push).toHaveBeenLastCalledWith("/account");
  expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
});

it("search still finds items inside the pages", async () => {
  await render(<MenuScreen />);
  await fireEvent.changeText(
    screen.getByLabelText("Search the menu"),
    "glossary",
  );
  expect(screen.getAllByText("Glossary").length).toBeGreaterThan(0);
  await fireEvent.changeText(
    screen.getByLabelText("Search the menu"),
    "crash reasons",
  );
  expect(screen.getAllByText("Crash reasons").length).toBeGreaterThan(0);
});

it("Update data has Update, Saved versions and Start over, and no account buttons", async () => {
  // Update data is for City admins.
  useFlow.setState({
    cloudUser: { id: "a1", email: "admin@example.test", username: "cityadmin", role: "admin" },
  } as never);
  await render(<MenuScreen group="update" />);
  expect(
    screen.getByText("Current rankings · Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026"),
  ).toBeTruthy();
  for (const heading of updateGroups)
    expect(screen.getByText(heading)).toBeTruthy();
  for (const item of [
    "Add new data & re-rank",
    "What changed last update",
    "Data files",
    "Save current rankings",
    "Open a saved file",
    "No saved versions yet",
    "Restore official rankings (FY26)",
  ])
    expect(screen.getAllByText(item).length).toBeGreaterThan(0);
  for (const gone of ["Change password", "Sign out", "Delete account"])
    expect(screen.queryByText(gone)).toBeNull();
});

it("the Account page runs name, username, email, password, then Delete account last", () => {
  const page = read("src/app/account.tsx");
  const at = (s: string) => page.indexOf(s);
  const order = [
    'title="Name (optional)"',
    'title="Username"',
    'title="Email"',
    'title="Password"',
    'title="Delete account"',
  ].map(at);
  expect(order.every((i) => i > 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(page).not.toMatch(/Saved versions/);
});

it("tours use the new Menu layout and names", () => {
  const all = Object.values(tourSteps).flat();
  const text = JSON.stringify(
    all.map((s) => [s.title, typeof s.body === "string" ? s.body : ""]),
  );
  expect(text).not.toMatch(/Menu → Explore|Replay tutorial|Menu header/);
  // Update data (admin only) is in the admin tour.
  expect(
    all.some((s) => s.route === "/section/update" && s.target === "menu-update"),
  ).toBe(true);
  expect(
    all.some(
      (s) => s.route === "/section/settings" && s.target === "menu-appearance",
    ),
  ).toBe(true);
  expect(all.some((s) => s.target === "menu-list")).toBe(true);
});

it("the footer is two centered lines", async () => {
  await render(<MenuScreen />);
  const first = screen.getByText(
    "© 2026 Chloé Li, Mariazucena Gonzalez & Nicole Nguyen",
  );
  const second = screen.getByText("Built for the City of Norman · v1.0");
  for (const line of [first, second])
    expect(line.props.style).toMatchObject({ textAlign: "center" });
});

const searchFor = (q: string) =>
  fireEvent.changeText(screen.getByLabelText("Search the menu"), q);

it("admins find the admin tools by any related word, including partial words", async () => {
  useFlow.setState({
    cloudUser: { id: "a1", email: "admin@example.test", username: "cityadmin", role: "admin" },
  } as never);
  await render(<MenuScreen />);
  const cases: [string, string][] = [
    ["final", "Finalize data"],
    ["finalize", "Finalize data"],
    ["finalise", "Finalize data"],
    ["offic", "Official versions"],
    ["official", "Official versions"],
    ["publish", "Finalize data"],
    ["official versions", "Official versions"],
    ["revert", "Official versions"],
    ["restore", "Official versions"],
    ["base data", "Finalize data"],
    ["year selector", "Official versions"],
    ["inbo", "Inbox"],
    ["inbox", "Inbox"],
    ["feedback", "Inbox"],
    ["reports", "Inbox"],
    ["messages", "Inbox"],
    ["watch line", "Watch line"],
    ["threshold", "Watch line"],
    ["0.80", "Watch line"],
  ];
  for (const [q, title] of cases) {
    await searchFor(q);
    expect([q, screen.queryAllByText(title).length > 0]).toEqual([q, true]);
  }
  await searchFor("final");
  await fireEvent.press(screen.getAllByText("Finalize data").at(-1)!);
  expect(router.push).toHaveBeenLastCalledWith("/account");
});

it("guests and regular accounts get no admin results, and a note for admin words", async () => {
  for (const user of [null, { id: "u1", email: "u@example.test", username: "resident", role: "user" }]) {
    useFlow.setState({ cloudUser: user } as never);
    const view = await render(<MenuScreen />);
    for (const q of ["final", "finalize", "offic", "publish", "inbo", "inbox", "messages", "threshold", "year selector", "revert"]) {
      await searchFor(q);
      for (const title of ["Finalize data", "Official versions", "Inbox", "Watch line"])
        expect([q, title, screen.queryAllByText(title).length]).toEqual([q, title, 0]);
      // With nothing else to show, the note replaces "Nothing in the menu matches".
      const none = screen.queryByText(/^\d+ results?$/) === null;
      if (none) expect([q, screen.queryByText("That’s for City admin accounts.") !== null]).toEqual([q, true]);
      expect(screen.queryByText(/Nothing in the menu matches/)).toBeNull();
    }
    for (const q of ["final", "finalize", "inbox", "threshold", "revert"]) {
      await searchFor(q);
      expect([q, screen.queryByText("That’s for City admin accounts.") !== null]).toEqual([q, true]);
    }
    // An ordinary miss still gets the shorter-word hint, which now finds things.
    await searchFor("zzqqxx");
    expect(screen.getByText(/Try a shorter word, like “data”, “map” or “ward”\./)).toBeTruthy();
    for (const q of ["data", "map", "ward"]) {
      await searchFor(q);
      expect([q, screen.queryByText(/result/)]).not.toEqual([q, null]);
    }
    await view.unmount();
  }
});
