// One popup at a time: a reset link shows only "Set a new password" (with a
// username field when the account has none); signing in to an account with
// no username shows only "Pick a username", password required.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccountPrompts } from "../src/components/AccountSheets";
import { claimUsername, setPassword } from "../src/services/cloud/session";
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
  setPassword: jest.fn(async () => {}),
  claimUsername: jest.fn(async () => {
    const { useFlow: store } = jest.requireActual<
      typeof import("../src/store/useFlow")
    >("../src/store/useFlow");
    const u = store.getState().cloudUser!;
    store.setState({ cloudUser: { ...u, username: "chloe_li" } });
  }),
  signOut: jest.fn(async () => {}),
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

beforeEach(() => {
  jest.clearAllMocks();
  useFlow.setState({ cloudAvailable: true, cloudNotice: null });
});

const type = async (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

it("reset link: one popup with a username field, and no second popup", async () => {
  useFlow.setState({
    cloudUser: { id: "u1", email: "a@example.test", username: null },
    cloudNotice: "recovery",
  });
  await render(<AccountPrompts />);
  expect(screen.getByText("Set a new password")).toBeTruthy();
  expect(screen.queryByText("Pick a username")).toBeNull();
  await type("Username", "chloe_li");
  await type("New password", "longenough1");
  await type("Confirm new password", "longenough1");
  await new Promise((r) => setTimeout(r, 600));
  await fireEvent.press(
    screen.getByRole("button", { name: "Save new password" }),
  );
  expect(setPassword).toHaveBeenCalledWith("longenough1");
  expect(claimUsername).toHaveBeenCalledWith("chloe_li");
  expect(screen.queryByText("Pick a username")).toBeNull();
  expect(screen.queryByText(/optional/i)).toBeNull();
});

it("reset link on an account with a username: only the new password", async () => {
  useFlow.setState({
    cloudUser: { id: "u1", email: "a@example.test", username: "chloe_li" },
    cloudNotice: "recovery",
  });
  await render(<AccountPrompts />);
  expect(screen.getByText("Set a new password")).toBeTruthy();
  expect(screen.queryByLabelText("Username")).toBeNull();
});

it("older account with no username: only Pick a username, password required", async () => {
  useFlow.setState({
    cloudUser: { id: "u1", email: "a@example.test", username: null },
  });
  await render(<AccountPrompts />);
  expect(screen.getByText("Pick a username")).toBeTruthy();
  expect(screen.queryByText("Set a new password")).toBeNull();
  expect(screen.queryByText(/optional|Leave it blank/i)).toBeNull();
  await type("Username", "chloe_li");
  await new Promise((r) => setTimeout(r, 600));
  const save = screen.getByRole("button", {
    name: "Save username and password",
  });
  // No password yet: can't save.
  expect(
    save.props.accessibilityState?.disabled ?? save.props["aria-disabled"],
  ).toBeTruthy();
  await type("Password", "longenough1");
  await type("Confirm password", "longenough1");
  await fireEvent.press(
    screen.getByRole("button", { name: "Save username and password" }),
  );
  expect(setPassword).toHaveBeenCalledWith("longenough1");
  expect(claimUsername).toHaveBeenCalledWith("chloe_li");
});
