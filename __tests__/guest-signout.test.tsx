// Guest notice (dismissible, once per visit, never blocking) and Sign out in
// Menu → Account: back to guest mode with "Signed out.", nothing on the
// device deleted.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  AccountPanel,
  GuestNotice,
  guestNoticeText,
} from "../src/components/AccountSheets";
import { signOut } from "../src/services/cloud/session";
import { useFlow } from "../src/store/useFlow";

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
  signOut: jest.fn(async () => {
    const { useFlow: store } = jest.requireActual<
      typeof import("../src/store/useFlow")
    >("../src/store/useFlow");
    store.setState({ cloudUser: null, cloudVersions: [] });
  }),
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

const deviceVersion = {
  id: "v1",
  name: "Before restore",
  savedAt: "2026-11-29T00:00:00Z",
  uploads: [],
  settings: {} as never,
};

beforeEach(() => {
  useFlow.setState({
    cloudAvailable: true,
    cloudUser: null,
    guestNoticeDismissed: false,
    savedVersions: [deviceVersion],
  });
});

it("shows the guest notice with Sign in, and hides it for this visit when closed", async () => {
  await render(<GuestNotice />);
  expect(screen.getByText(guestNoticeText)).toBeTruthy();
  expect(guestNoticeText).toBe(
    "You’re using Norman Flow as a guest. Your saved versions stay only on this device and aren’t backed up. Sign in to keep them across devices.",
  );
  expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Close guest notice" }),
  );
  expect(screen.queryByText(guestNoticeText)).toBeNull();
  expect(useFlow.getState().guestNoticeDismissed).toBe(true);
});

it("shows no guest notice when signed in or when sign-in isn't available", async () => {
  useFlow.setState({ cloudAvailable: false });
  await render(<GuestNotice />);
  expect(screen.queryByText(guestNoticeText)).toBeNull();
  useFlow.setState({
    cloudAvailable: true,
    cloudUser: { id: "u1", email: "a@example.test", username: "chloe_li" },
  });
  await render(<GuestNotice />);
  expect(screen.queryByText(guestNoticeText)).toBeNull();
});

it("signs out from Menu → Account and keeps this device's versions", async () => {
  useFlow.setState({
    cloudUser: { id: "u1", email: "a@example.test", username: "chloe_li" },
  });
  await render(<AccountPanel />);
  expect(screen.getByText("Signed in as chloe_li")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
  // Two steps: "Sign out now?" first; nothing happens until it's confirmed.
  expect(screen.getByText("Sign out now?")).toBeTruthy();
  expect(signOut).not.toHaveBeenCalled();
  const buttons = screen.getAllByRole("button", { name: "Sign out" });
  await fireEvent.press(buttons[buttons.length - 1]);
  expect(signOut).toHaveBeenCalled();
  expect(await screen.findByText("Signed out.")).toBeTruthy();
  expect(screen.getByText("Using Norman Flow as a guest")).toBeTruthy();
  expect(useFlow.getState().savedVersions).toEqual([deviceVersion]);
});
