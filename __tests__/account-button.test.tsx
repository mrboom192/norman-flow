// The Menu header's account button: hidden without sign-in, "Sign in" when
// signed out (opens Sign in), and "Account, signed in as …" with a green dot
// when signed in (opens the account sheet).
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  AccountMenuButton,
  signedInDot,
} from "../src/components/AccountSheets";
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

const props = { onShowSavedVersions: jest.fn(), onMessage: jest.fn() };

it("is hidden when sign-in isn't available", async () => {
  useFlow.setState({ cloudAvailable: false, cloudUser: null });
  await render(<AccountMenuButton {...props} />);
  expect(screen.queryByLabelText("Sign in")).toBeNull();
});

it("opens Sign in when signed out", async () => {
  useFlow.setState({ cloudAvailable: true, cloudUser: null });
  await render(<AccountMenuButton {...props} />);
  const button = screen.getByLabelText("Sign in");
  expect(button.props.style).toMatchObject({ width: 46, height: 46 });
  await fireEvent.press(button);
  expect(screen.getByText("Sign in with password")).toBeTruthy();
  expect(screen.getByText("Email me a one-time sign-in link")).toBeTruthy();
  expect(screen.getByText("Forgot password?")).toBeTruthy();
});

it("shows a green dot and opens the account sheet when signed in", async () => {
  useFlow.setState({
    cloudAvailable: true,
    cloudUser: { id: "u1", email: "chloe@example.test", username: "chloe_li" },
  });
  await render(<AccountMenuButton {...props} />);
  const button = screen.getByLabelText("Account, signed in as chloe_li");
  expect(JSON.stringify(screen.toJSON())).toContain(signedInDot);
  await fireEvent.press(button);
  expect(screen.getByText("Signed in as chloe_li")).toBeTruthy();
  for (const label of [
    "Saved versions",
    "Change password",
    "Sign out",
    "Delete my account",
  ])
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Saved versions" }));
  expect(props.onShowSavedVersions).toHaveBeenCalled();
});
