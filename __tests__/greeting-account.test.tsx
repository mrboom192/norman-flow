// Greeting, initials and the header's Help and account buttons.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { HeaderButtons } from "../src/components/HeaderButtons";
import { greetingFor, initialsFor } from "../src/services/cloud/accounts";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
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

it("greets by first name, then username, and welcomes guests", () => {
  expect(greetingFor(null)).toBe("Welcome to Norman Flow");
  expect(greetingFor({ username: "chloe_li", firstName: "Chloé" })).toBe(
    "Hi, Chloé",
  );
  expect(greetingFor({ username: "chloe_li", firstName: " " })).toBe(
    "Hi, chloe_li",
  );
});

it("uses first and last initials, or the username's first letter", () => {
  expect(
    initialsFor({ username: "x", firstName: "chloé", lastName: "li" }),
  ).toBe("CL");
  expect(initialsFor({ username: "nicole_n" })).toBe("N");
  expect(initialsFor(null)).toBe("");
});

beforeEach(() => {
  useFlow.setState({
    cloudAvailable: true,
    cloudUser: null,
    presenting: false,
  });
});

it("shows Tours and help plus Sign in for guests, the same size", async () => {
  await render(<HeaderButtons />);
  const help = screen.getByRole("button", { name: "Tours and help" });
  const account = screen.getByRole("button", { name: "Sign in" });
  const size = (el: { props: Record<string, unknown> }) => {
    const style = (
      typeof el.props.style === "function"
        ? (el.props.style as (s: object) => object)({ pressed: false })
        : el.props.style
    ) as { width: number; height: number };
    return [style.width, style.height];
  };
  expect(size(help)).toEqual(size(account));
});

it("shows initials when signed in, and hides the account button while presenting", async () => {
  useFlow.setState({
    cloudUser: {
      id: "u1",
      email: "a@example.test",
      username: "chloe_li",
      firstName: "Chloé",
      lastName: "Li",
    },
  });
  await render(<HeaderButtons />);
  expect(screen.getByRole("button", { name: "Account" })).toBeTruthy();
  expect(screen.getByText("CL", { includeHiddenElements: true })).toBeTruthy();
  useFlow.setState({ presenting: true });
  await render(<HeaderButtons />);
  expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
  expect(screen.getByRole("button", { name: "Tours and help" })).toBeTruthy();
});

it("adds private first and last name columns and a case-insensitive unique username", () => {
  const sql = readFileSync(join(__dirname, "../supabase/schema.sql"), "utf8");
  expect(sql).toMatch(/add column if not exists first_name text/);
  expect(sql).toMatch(/add column if not exists last_name text/);
  expect(sql).toMatch(
    /create unique index if not exists profiles_username_lower_key\s+on public\.profiles \(lower\(username\)\)/,
  );
  expect(sql).toMatch(/username text not null unique/);
});
