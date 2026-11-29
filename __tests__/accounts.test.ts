// Accounts with usernames: rules, wording, and the sign-in calls through a
// fake Supabase client (no network). The SQL and server function are checked
// for the privacy rules they promise.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import {
  accountText,
  identifierKind,
  linkDetails,
  normalizeUsername,
  passwordProblem,
  passwordStrength,
  signedInOutsideApp,
  usernameProblem,
} from "../src/services/cloud/accounts";
import { useFlow } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

type Call = [string, unknown];
const mockCalls: Call[] = [];
const mockAccounts = [
  {
    username: "chloe_li",
    email: "chloe@example.test",
    password: "correct-horse",
  },
];
let mockTaken = new Set(["chloe_li"]);
let mockFunctionDeployed = true;
const httpError = (status: number, body: unknown) => ({
  data: null,
  error: {
    name: "FunctionsHttpError",
    context: { status, json: async () => body },
  },
});
const mockClient = {
  rpc: async (name: string, args: { wanted: string }) => {
    mockCalls.push([`rpc:${name}`, args]);
    return { data: !mockTaken.has(args.wanted), error: null };
  },
  functions: {
    invoke: async (
      name: string,
      { body }: { body: Record<string, string> },
    ) => {
      mockCalls.push([`fn:${name}:${body.action}`, body]);
      if (!mockFunctionDeployed) return httpError(404, {});
      if (body.action !== "password")
        return { data: { ok: true }, error: null };
      const account = mockAccounts.find((a) => a.username === body.identifier);
      return account && account.password === body.password
        ? { data: { access_token: "a", refresh_token: "r" }, error: null }
        : httpError(400, { error: "invalid" });
    },
  },
  auth: {
    setSession: async (tokens: unknown) => {
      mockCalls.push(["setSession", tokens]);
      return { error: null };
    },
    signInWithPassword: async ({ email, password }: Record<string, string>) => {
      mockCalls.push(["signInWithPassword", email]);
      const ok = mockAccounts.some(
        (a) => a.email === email && a.password === password,
      );
      return {
        error: ok
          ? null
          : {
              name: "AuthApiError",
              status: 400,
              message: "Invalid login credentials",
            },
      };
    },
    signInWithOtp: async (args: {
      email: string;
      options: { shouldCreateUser: boolean };
    }) => {
      mockCalls.push(["signInWithOtp", args]);
      const exists = mockAccounts.some((a) => a.email === args.email);
      return {
        error: exists
          ? null
          : {
              name: "AuthApiError",
              status: 422,
              message: "Signups not allowed for otp",
            },
      };
    },
    resetPasswordForEmail: async (email: string) => {
      mockCalls.push(["resetPasswordForEmail", email]);
      return { error: null };
    },
    signUp: async (args: {
      email: string;
      options: { data: { username: string } };
    }) => {
      mockCalls.push(["signUp", args]);
      return { data: { session: null }, error: null };
    },
    updateUser: async (args: unknown) => {
      mockCalls.push(["updateUser", args]);
      return { error: null };
    },
    signOut: async () => ({ error: null }),
  },
  from: (table: string) => ({
    insert: async (row: { username: string }) => {
      mockCalls.push([`insert:${table}`, row]);
      if (mockTaken.has(row.username))
        return { error: { code: "23505", message: "duplicate" } };
      mockTaken.add(row.username);
      return { error: null };
    },
  }),
};
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => mockClient,
  authRedirectUrl: () => "https://example.test/menu",
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const session =
  require("../src/services/cloud/session") as typeof import("../src/services/cloud/session");

const root = join(__dirname, "..");

beforeEach(() => {
  mockCalls.length = 0;
  mockTaken = new Set(["chloe_li"]);
  mockFunctionDeployed = true;
  useFlow.setState({ cloudUser: null, cloudNotice: null });
});

it("checks usernames: 3–20 letters, numbers or _, not case-sensitive", () => {
  expect(normalizeUsername("  Chloe_Li ")).toBe("chloe_li");
  expect(usernameProblem("ab")).toMatch(/at least 3/);
  expect(usernameProblem("a".repeat(21))).toMatch(/20 characters/);
  expect(usernameProblem("chloé")).toMatch(/letters, numbers/);
  expect(usernameProblem("has space")).toMatch(/letters, numbers/);
  expect(usernameProblem("Group_5")).toBeNull();
  expect(identifierKind("chloe_li")).toBe("username");
  expect(identifierKind("chloe@example.test")).toBe("email");
  expect(identifierKind("chloe@")).toBe("invalid");
});

it("needs 8+ character passwords and gives a simple strength hint", () => {
  expect(passwordProblem("short")).toMatch(/8 characters/);
  expect(passwordProblem("12345678")).toBeNull();
  expect(passwordStrength("").label).toBe("");
  expect(passwordStrength("short").label).toBe("Too short");
  expect(passwordStrength("abcdefgh").level).toBe(1);
  expect(passwordStrength("abcdefgh12").level).toBe(1);
  expect(passwordStrength("Abcdefgh12").level).toBe(2);
  expect(passwordStrength("Abcdefgh12!?xyz").level).toBe(3);
});

it("checks whether a username is taken without seeing any email", async () => {
  expect(await session.checkUsername("Chloe_Li")).toBe("taken");
  expect(await session.checkUsername("nicole_n")).toBe("available");
  expect(await session.checkUsername("x")).toBe("invalid");
  expect(mockCalls[0]).toEqual([
    "rpc:username_available",
    { wanted: "chloe_li" },
  ]);
});

it("creates an account with the lowercase username in the sign-up details", async () => {
  const result = await session.createAccount({
    username: "Nicole_N",
    email: "nicole@example.test",
    password: "a-good-password",
  });
  expect(result.signedIn).toBe(false); // Confirm email is on
  const signUp = mockCalls.find(([n]) => n === "signUp")?.[1] as {
    options: { data: { username: string }; emailRedirectTo: string };
  };
  expect(signUp.options.data.username).toBe("nicole_n");
  await expect(
    session.createAccount({
      username: "chloe_li",
      email: "x@example.test",
      password: "a-good-password",
    }),
  ).rejects.toThrow(accountText.usernameTaken);
  await expect(
    session.createAccount({
      username: "new_user",
      email: "x@example.test",
      password: "short",
    }),
  ).rejects.toThrow(/8 characters/);
});

it("signs in with a username through the server function, never fetching the email", async () => {
  await session.signInWithPassword("Chloe_Li", "correct-horse");
  expect(mockCalls.map(([n]) => n)).toEqual([
    "fn:account-auth:password",
    "setSession",
  ]);
  expect(JSON.stringify(mockCalls)).not.toContain("chloe@example.test");
});

it("signs in with an email and a password", async () => {
  await session.signInWithPassword("chloe@example.test", "correct-horse");
  expect(mockCalls).toEqual([["signInWithPassword", "chloe@example.test"]]);
});

it("says the same thing for a wrong password, unknown username or unknown email", async () => {
  for (const [id, pw] of [
    ["chloe_li", "wrong-password"],
    ["nobody_here", "correct-horse"],
    ["chloe@example.test", "wrong-password"],
    ["nobody@example.test", "whatever1"],
  ])
    await expect(session.signInWithPassword(id, pw)).rejects.toThrow(
      "Wrong username/email or password.",
    );
});

it("emails sign-in links without creating accounts or revealing which exist", async () => {
  // Email that exists, email that doesn't, username: no error either way.
  await expect(
    session.sendSignInLink("chloe@example.test"),
  ).resolves.toBeUndefined();
  await expect(
    session.sendSignInLink("nobody@example.test"),
  ).resolves.toBeUndefined();
  await expect(session.sendSignInLink("Chloe_Li")).resolves.toBeUndefined();
  const otp = mockCalls.filter(([n]) => n === "signInWithOtp");
  for (const [, args] of otp)
    expect(
      (args as { options: { shouldCreateUser: boolean } }).options
        .shouldCreateUser,
    ).toBe(false);
  expect(mockCalls.find(([n]) => n === "fn:account-auth:link")?.[1]).toEqual({
    action: "link",
    identifier: "chloe_li",
    redirectTo: "https://example.test/menu",
  });
  expect(accountText.linkSent).toMatch(/^If an account exists, we sent a link/);
});

it("sends password resets to the account's address, by email or username", async () => {
  await session.sendPasswordReset("chloe@example.test");
  await session.sendPasswordReset("chloe_li");
  expect(mockCalls.map(([n]) => n)).toEqual([
    "resetPasswordForEmail",
    "fn:account-auth:reset",
  ]);
});

it("explains when username sign-in isn't set up on the server yet", async () => {
  mockFunctionDeployed = false;
  await expect(
    session.signInWithPassword("chloe_li", "correct-horse"),
  ).rejects.toThrow(accountText.usernameFunctionMissing);
});

it("lets older link-only accounts pick a username and add a password", async () => {
  useFlow.setState({
    cloudUser: { id: "u1", email: "old@example.test", username: null },
  });
  await expect(session.claimUsername("chloe_li")).rejects.toThrow(
    accountText.usernameTaken,
  );
  await session.setPassword("another-good-one");
  await session.claimUsername("Old_Friend");
  expect(useFlow.getState().cloudUser?.username).toBe("old_friend");
  await expect(session.setPassword("short")).rejects.toThrow(/8 characters/);
});

it("spots reset links and sign-in links opened in a phone's browser", () => {
  expect(
    linkDetails(
      "https://x.test/menu#access_token=a&refresh_token=b&type=recovery",
    ),
  ).toEqual({ hasTokens: true, recovery: true });
  expect(
    linkDetails("https://x.test/menu#access_token=a&type=magiclink"),
  ).toEqual({
    hasTokens: true,
    recovery: false,
  });
  expect(linkDetails("https://x.test/menu")).toEqual({
    hasTokens: false,
    recovery: false,
  });
  const iphone = {
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
    platform: "iPhone",
    maxTouchPoints: 5,
  };
  expect(signedInOutsideApp(iphone, true)).toBe(true);
  expect(
    signedInOutsideApp({ ...iphone, displayModeInstalled: true }, true),
  ).toBe(false);
  expect(signedInOutsideApp(iphone, false)).toBe(false);
  expect(
    signedInOutsideApp(
      {
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
        platform: "MacIntel",
        maxTouchPoints: 0,
      },
      true,
    ),
  ).toBe(false);
  expect(accountText.browserSignedIn).toBe(
    "You’re signed in here. To use the installed app, sign in there with your password or a new link.",
  );
});

it("keeps emails private in the database and the server function", () => {
  const sql = readFileSync(join(root, "supabase/schema.sql"), "utf8");
  expect(sql).toMatch(/alter table public\.profiles enable row level security/);
  // Only the server's secret key may turn a username into an email.
  expect(sql).toMatch(
    /revoke all on function public\.email_for_username\(text\) from public, anon, authenticated/,
  );
  expect(sql).toMatch(
    /grant execute on function public\.email_for_username\(text\) to service_role/,
  );
  expect(sql).not.toMatch(
    /grant execute on function public\.email_for_username\(text\) to (anon|authenticated)/,
  );
  // The availability check returns a boolean only.
  expect(sql).toMatch(
    /function public\.username_available\(wanted text\)\s+returns boolean/,
  );
  const fn = readFileSync(
    join(root, "supabase/functions/account-auth/index.ts"),
    "utf8",
  );
  // Responses carry tokens, ok or an error code; never the email.
  const responses = fn.match(/json\(\{[^}]*\}/g) ?? [];
  expect(responses.length).toBeGreaterThan(3);
  for (const r of responses) expect(r).not.toMatch(/email/);
  // The app's code never asks the database for someone's email.
  const app = readFileSync(join(root, "src/services/cloud/session.ts"), "utf8");
  expect(app).not.toContain("email_for_username");
});
