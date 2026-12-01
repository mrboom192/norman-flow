// Saved accounts, switching, sign-out to the next account, removing an
// account, and password reset on the website, against a fake Supabase
// client. Sessions live in the (faked) secure store, one per account.
import { beforeEach, expect, it, jest } from "@jest/globals";
import {
  act,
  fireEvent,
  render,
  screen,
} from "@testing-library/react-native";
import type { ReactNode } from "react";
import {
  maskEmail,
  maxRecentAccounts,
  rememberAccount,
} from "../src/services/cloud/recentAccounts";
import { linkError, resetText } from "../src/services/cloud/resetLink";
import {
  effectiveWatchLine,
  isAdminState,
  useFlow,
} from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
// The phone's secure storage, in memory.
const mockSecure = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  setItemAsync: async (k: string, v: string) => void mockSecure.set(k, v),
  getItemAsync: async (k: string) => mockSecure.get(k) ?? null,
  deleteItemAsync: async (k: string) => void mockSecure.delete(k),
}));
jest.mock("../src/services/cloud/config", () => ({
  cloudConfigured: true,
  cloudConfig: { url: "https://project.example.test", key: "public-key" },
}));
jest.mock("../src/services/cloud/sync", () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ...(jest.requireActual("../src/services/cloud/sync") as object),
  cloudReachable: async () => true,
  listCloudVersions: async () => [],
}));
jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
}));
jest.mock("../src/components/InfoPage", () => ({
  InfoPage: ({ children }: { children: ReactNode }) => children,
  InfoSection: ({ children }: { children: ReactNode }) => children,
  Paragraph: ({ children }: { children: ReactNode }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require("react-native") as typeof import("react-native");
    return <Text>{children}</Text>;
  },
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);
global.fetch = jest.fn(async () => new Response("{}")) as unknown as typeof fetch;

// Three accounts; B is a City admin with her own watch line.
const users = {
  A: { id: "user-a", email: "alex@example.test", username: "alex", role: "user", watch_line: null },
  B: { id: "user-b", email: "bea@example.test", username: "bea", role: "admin", watch_line: 0.7 },
  C: { id: "user-c", email: "cam@example.test", username: "cam", role: "user", watch_line: null },
} as const;
type Who = keyof typeof users;
type Session = { access_token: string; refresh_token: string; user: { id: string; email: string; user_metadata: object } };

let listeners: ((event: string, session: Session | null) => void)[] = [];
let active: Session | null = null;
let valid = new Map<string, Who>(); // refresh token → account
let next = 1;
const calls: { op: string; args: unknown[] }[] = [];
const emit = (event: string) => listeners.forEach((l) => l(event, active));
const sessionFor = (who: Who): Session => {
  const token = `refresh-${who}-${next++}`;
  valid.set(token, who);
  return {
    access_token: `access-${who}`,
    refresh_token: token,
    user: { id: users[who].id, email: users[who].email, user_metadata: {} },
  };
};
const mockClient = {
  auth: {
    onAuthStateChange: (cb: (e: string, s: Session | null) => void) => {
      listeners.push(cb);
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
    signInWithPassword: async ({ email }: { email: string }) => {
      const who = (Object.keys(users) as Who[]).find((k) => users[k].email === email)!;
      active = sessionFor(who);
      emit("SIGNED_IN");
      return { data: { session: active }, error: null };
    },
    setSession: async (t: { refresh_token: string }) => {
      const who = valid.get(t.refresh_token);
      if (!who) return { data: { user: null }, error: { message: "Invalid Refresh Token" } };
      active = sessionFor(who);
      emit("SIGNED_IN");
      return { data: { user: active.user, session: active }, error: null };
    },
    signOut: async ({ scope }: { scope?: string } = {}) => {
      calls.push({ op: "signOut", args: [scope] });
      if (active) valid.delete(active.refresh_token);
      if (scope === "global" && active)
        for (const [t, who] of valid)
          if (users[who].id === active.user.id) valid.delete(t);
      active = null;
      emit("SIGNED_OUT");
      return { error: null };
    },
    resetPasswordForEmail: async (email: string, opts: unknown) => {
      calls.push({ op: "reset", args: [email, opts] });
      return { error: null };
    },
    updateUser: async (patch: unknown) => {
      calls.push({ op: "updateUser", args: [patch] });
      return { error: null };
    },
    getUser: async () => ({ data: { user: active?.user ?? null } }),
    getSession: async () => ({ data: { session: active } }),
  },
  functions: {
    invoke: async (name: string, opts: { body: unknown }) => {
      calls.push({ op: `fn:${name}`, args: [opts.body] });
      return { data: { ok: true }, error: null };
    },
  },
  from: (table: string) => {
    let id = "";
    const chain = {
      select: () => chain,
      eq: (_c: string, v: string) => {
        id = v;
        return chain;
      },
      maybeSingle: async () => {
        const u = Object.values(users).find((x) => x.id === id);
        return { data: table === "profiles" && u ? { ...u, first_name: null, last_name: null } : null, error: null };
      },
    };
    return chain;
  },
};
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => mockClient,
  authRedirectUrl: () => "normanflow://menu",
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const session = require("../src/services/cloud/session") as typeof import("../src/services/cloud/session");
const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
const signIn = async (who: Who) => {
  await session.signInWithPassword(users[who].email, "a-long-password");
  await flush();
};
const state = () => useFlow.getState();
const saved = () => state().recentAccounts.map((a) => [a.username, a.hasSession]);

beforeEach(async () => {
  listeners = listeners.slice(0, 1);
  active = null;
  valid = new Map();
  calls.length = 0;
  mockSecure.clear();
  useFlow.setState({
    cloudUser: null,
    recentAccounts: [],
    homePins: [],
    cloudVersions: [],
    inboxUnread: 0,
  });
  await session.startCloud();
});

it("remembers accounts with a masked email and never a password", async () => {
  await signIn("A");
  const [a] = state().recentAccounts;
  expect(a).toMatchObject({
    id: users.A.id,
    username: "alex",
    displayName: "alex",
    maskedEmail: "a•••@example.test",
    hasSession: true,
  });
  expect(JSON.stringify(state().recentAccounts)).not.toMatch(/password|alex@/);
  // The session itself is in secure storage, under its own key.
  expect([...mockSecure.keys()]).toEqual([`nf_session_${users.A.id}`]);
  expect(maskEmail("xia@gmail.com")).toBe("x•••@gmail.com");
});

it("switches accounts: data stays separate and the admin role follows", async () => {
  await signIn("A");
  useFlow.setState({
    homePins: [{ type: "ward", ward: 3 }],
    cloudVersions: [{ id: "a-1" } as never],
    inboxUnread: 0,
  });
  // Add another account: A stays saved.
  await signIn("B");
  expect(state().cloudUser?.id).toBe(users.B.id);
  expect(state().homePins).toEqual([]);
  expect(state().cloudVersions).toEqual([]);
  expect(isAdminState(state())).toBe(true);
  expect(effectiveWatchLine(state())).toBe(0.7);
  expect(saved()).toEqual([
    ["bea", true],
    ["alex", true],
  ]);
  // Back to A without a password: A isn't an admin and sees 0.80.
  useFlow.setState({ inboxUnread: 4 });
  await act(async () => {
    expect(await session.switchAccount(users.A.id)).toBe("switched");
  });
  await flush();
  expect(state().cloudUser?.id).toBe(users.A.id);
  expect(isAdminState(state())).toBe(false);
  expect(effectiveWatchLine(state())).toBe(0.8);
  expect(state().inboxUnread).toBe(0);
});

it("asks for the password when a saved session expired", async () => {
  await signIn("A");
  await signIn("C");
  valid.clear(); // A's saved session no longer works
  await act(async () => {
    expect(await session.switchAccount(users.A.id)).toBe("password");
  });
  expect(state().cloudUser?.id).toBe(users.C.id);
  expect(state().recentAccounts.find((a) => a.id === users.A.id)?.hasSession).toBe(false);
});

it("sign out signs out only the current account and falls back to the next", async () => {
  await signIn("A");
  await signIn("B");
  await act(async () => {
    await session.signOut();
  });
  await flush();
  expect(calls.find((c) => c.op === "signOut")?.args).toEqual(["local"]);
  expect(state().cloudUser?.id).toBe(users.A.id);
  // B stays listed, but needs its password next time.
  expect(saved()).toEqual(
    expect.arrayContaining([
      ["alex", true],
      ["bea", false],
    ]),
  );
  // The last one signs out to guest.
  await act(async () => {
    await session.signOut();
  });
  await flush();
  expect(state().cloudUser).toBeNull();
});

it("removes an account from this device (its saved session too)", async () => {
  await signIn("A");
  await signIn("B");
  await act(async () => {
    await session.removeAccount(users.A.id);
  });
  expect(state().recentAccounts.map((a) => a.username)).toEqual(["bea"]);
  expect(mockSecure.has(`nf_session_${users.A.id}`)).toBe(false);
  expect(state().cloudUser?.id).toBe(users.B.id);
  // Removing the current one signs it out here (no other saved: guest).
  await act(async () => {
    await session.removeAccount(users.B.id);
  });
  await flush();
  expect(state().recentAccounts).toEqual([]);
  expect(state().cloudUser).toBeNull();
});

it("keeps at most 5 accounts on a device", () => {
  let list: ReturnType<typeof rememberAccount>["list"] = [];
  const dropped: string[] = [];
  for (let i = 1; i <= 7; i++) {
    const r = rememberAccount(list, {
      id: `u${i}`,
      displayName: `User ${i}`,
      username: `user${i}`,
      maskedEmail: "u•••@example.test",
      hasSession: true,
      lastUsed: i,
    });
    list = r.list;
    dropped.push(...r.dropped.map((a) => a.id));
  }
  expect(list).toHaveLength(maxRecentAccounts);
  expect(dropped).toEqual(["u1", "u2"]);
});

it("reset emails always open the website's reset page", async () => {
  await session.sendPasswordReset("alex@example.test");
  expect(calls.find((c) => c.op === "reset")?.args).toEqual([
    "alex@example.test",
    { redirectTo: "https://normanflow.netlify.app/reset-password" },
  ]);
  await session.sendPasswordReset("alex");
  expect(calls.find((c) => c.op === "fn:account-auth")?.args[0]).toMatchObject({
    action: "reset",
    redirectTo: "https://normanflow.netlify.app/reset-password",
  });
});

it("the reset page saves the new password and signs that account out everywhere", async () => {
  await signIn("A");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: ResetPassword } = require("../src/app/reset-password") as {
    default: () => ReactNode;
  };
  await render(<ResetPassword />);
  expect(await screen.findByText("Choose a new password")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("New password"), "Sunflower-Kettle-42");
  await fireEvent.changeText(screen.getByLabelText("Confirm new password"), "Sunflower-Kettle-42");
  await fireEvent.press(screen.getByText("Save new password"));
  expect(await screen.findByText(resetText.done)).toBeTruthy();
  expect(screen.getByText("Sign in")).toBeTruthy();
  expect(calls.find((c) => c.op === "updateUser")?.args).toEqual([
    { password: "Sunflower-Kettle-42" },
  ]);
  expect(calls.filter((c) => c.op === "signOut").map((c) => c.args[0])).toContain("global");
  // Not in the password-free quick switch until it signs in again.
  expect(state().recentAccounts[0]).toMatchObject({ username: "alex", hasSession: false });
  expect(mockSecure.size).toBe(0);
});

it("an expired or used link says so, with Send a new link", async () => {
  expect(
    linkError(
      "https://normanflow.netlify.app/reset-password#error=access_denied&error_code=otp_expired",
    ),
  ).toBe(true);
  expect(linkError("https://normanflow.netlify.app/reset-password")).toBe(false);
  jest.useFakeTimers();
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { default: ResetPassword } = require("../src/app/reset-password") as {
      default: () => ReactNode;
    };
    await render(<ResetPassword />);
    await act(async () => {
      jest.advanceTimersByTime(6500);
    });
    expect(screen.getByText(resetText.expired)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Username or email"), "alex@example.test");
    await fireEvent.press(screen.getByText("Send a new link"));
    await act(async () => {
      await Promise.resolve();
    });
    expect(calls.find((c) => c.op === "reset")?.args[1]).toEqual({
      redirectTo: "https://normanflow.netlify.app/reset-password",
    });
  } finally {
    jest.useRealTimers();
  }
});
