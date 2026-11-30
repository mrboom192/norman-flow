// Account page fixes: first and last name save (and show the real error when
// they can't), green success messages, and Change password with the current
// password checked first. Runs the real session code on a fake Supabase.
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { buildTheme } from "../src/theme";
import { appColors } from "../src/theme/palette";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock("../src/components/Pegasus", () => ({ PegasusMark: () => null }));
jest.mock("../src/components/InfoPage", () => ({
  InfoPage: ({ children }: { children: ReactNode }) => children,
  InfoSection: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("../src/components/TourSpot", () => ({
  TourSpot: ({ children }: { children: ReactNode }) => children,
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

// A fake profiles table (one row, as row-level security shows it) and auth.
type Profile = {
  username: string | null;
  first_name?: string | null;
  last_name?: string | null;
};
let mockProfile: Profile | null;
let mockNameColumns: boolean;
let mockPassword: string;
let mockTaken: string[];
const mockCalls: string[] = [];
const mockClient = {
  from: () => {
    const q = {
      op: "select",
      patch: null as Record<string, unknown> | null,
      cols: "",
    };
    const run = async (single: boolean) => {
      const touchesNames =
        /first_name/.test(q.cols) ||
        Boolean(q.patch && "first_name" in q.patch);
      if (touchesNames && !mockNameColumns)
        return {
          data: null,
          error:
            q.op === "select"
              ? {
                  code: "42703",
                  message: "column profiles.first_name does not exist",
                }
              : {
                  code: "PGRST204",
                  message:
                    "Could not find the 'first_name' column of 'profiles' in the schema cache",
                },
        };
      if (q.op === "update") {
        mockCalls.push(`update:${Object.keys(q.patch!).join(",")}`);
        if (!mockProfile) return { data: [], error: null };
        if (mockTaken.includes(String(q.patch!.username)))
          return { data: null, error: { code: "23505", message: "dup" } };
        mockProfile = { ...mockProfile, ...q.patch };
        return { data: [{ user_id: "user-1" }], error: null };
      }
      if (q.op === "insert") {
        mockProfile = { username: String(q.patch!.username) };
        return { data: null, error: null };
      }
      mockCalls.push(`select:${q.cols}`);
      return { data: single ? mockProfile : [mockProfile], error: null };
    };
    const chain = {
      update: (patch: Record<string, unknown>) => {
        q.op = "update";
        q.patch = patch;
        return chain;
      },
      insert: (row: Record<string, unknown>) => {
        q.op = "insert";
        q.patch = row;
        return chain;
      },
      select: (cols: string) => {
        if (q.op === "select") q.cols = cols;
        return chain;
      },
      eq: () => chain,
      maybeSingle: () => run(true),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
        run(false).then(ok, bad),
    };
    return chain;
  },
  rpc: async () => ({ data: true, error: null }),
  auth: {
    signInWithPassword: async ({ password }: { password: string }) => {
      mockCalls.push("signIn");
      return password === mockPassword
        ? { data: {}, error: null }
        : {
            data: {},
            error: { message: "Invalid login credentials", status: 400 },
          };
    },
    updateUser: async ({ password }: { password: string }) => {
      mockCalls.push("updateUser");
      mockPassword = password;
      return { error: null };
    },
    signOut: async () => {
      mockCalls.push("signOut");
      return { error: null };
    },
  },
};
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => mockClient,
  authRedirectUrl: () => "https://example.test/menu",
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const session =
  require("../src/services/cloud/session") as typeof import("../src/services/cloud/session");
const { ChangePasswordForm, StatusNote, successMs } =
  require("../src/components/AccountSheets") as typeof import("../src/components/AccountSheets");
const AccountPage = (
  require("../src/app/account") as typeof import("../src/app/account")
).default;
/* eslint-enable @typescript-eslint/no-require-imports */

beforeEach(() => {
  mockProfile = { username: "chloe_li", first_name: null, last_name: null };
  mockNameColumns = true;
  mockPassword = "old-Password-1";
  mockTaken = ["taken_name"];
  mockCalls.length = 0;
  useFlow.setState({
    online: true,
    cloudAvailable: true,
    presenting: false,
    cloudUser: {
      id: "user-1",
      email: "staff@example.test",
      username: "chloe_li",
    },
  });
});
afterEach(() => {
  jest.useRealTimers();
});

it("saves the name, reads it back from Supabase and updates the greeting", async () => {
  const saved = await session.saveProfileNames("  Chloé ", "Li");
  expect(saved).toEqual({ firstName: "Chloé", lastName: "Li" });
  expect(mockProfile).toMatchObject({ first_name: "Chloé", last_name: "Li" });
  // Read back after the update, so the save is confirmed.
  expect(mockCalls).toEqual([
    "update:first_name,last_name",
    "select:username, first_name, last_name",
  ]);
  const { greetingFor } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("../src/services/cloud/accounts") as typeof import("../src/services/cloud/accounts");
  expect(greetingFor(useFlow.getState().cloudUser)).toBe("Hi, Chloé");
});

it("says the database needs the name columns (with the SQL) instead of failing silently", async () => {
  mockNameColumns = false;
  await expect(session.saveProfileNames("Chloé", "Li")).rejects.toThrow(
    session.nameColumnsMissing,
  );
  expect(useFlow.getState().cloudUser?.firstName).toBeUndefined();
  expect(session.nameColumnsSql).toMatch(
    /add column if not exists first_name text/,
  );
  expect(session.nameColumnsSql).toMatch(
    /add column if not exists last_name text/,
  );
  expect(session.nameColumnsSql).toMatch(/notify pgrst, 'reload schema'/);
});

it("reports an account with no profile row instead of saving nothing", async () => {
  mockProfile = null;
  await expect(session.saveProfileNames("Chloé", "Li")).rejects.toThrow(
    "Your account has no profile yet. Save a username first.",
  );
});

it("changes the username, confirms it from Supabase, and refuses a taken one", async () => {
  await expect(session.changeUsername("New_Name")).resolves.toBe("new_name");
  expect(useFlow.getState().cloudUser?.username).toBe("new_name");
  await expect(session.changeUsername("taken_name")).rejects.toThrow(
    "That username is taken. Try another.",
  );
});

it("checks the current password first and changes nothing when it's wrong", async () => {
  await expect(
    session.changePassword("wrong-one", "brand-New-Pass-2"),
  ).rejects.toThrow("Current password is incorrect");
  expect(mockPassword).toBe("old-Password-1");
  expect(mockCalls).toEqual(["signIn"]);

  await session.changePassword("old-Password-1", "brand-New-Pass-2");
  expect(mockPassword).toBe("brand-New-Pass-2");
  expect(mockCalls).toEqual(["signIn", "signIn", "updateUser"]);
  // Still signed in.
  expect(mockCalls).not.toContain("signOut");
  expect(useFlow.getState().cloudUser?.id).toBe("user-1");
});

const field = (label: string) => screen.getByLabelText(label);

it("Change password has Current, New and Confirm, with the right autofill", async () => {
  await render(<ChangePasswordForm />);
  const labels = screen
    .getAllByLabelText(/password$/i)
    .filter((el) => el.props.secureTextEntry !== undefined)
    .map((el) => [el.props.accessibilityLabel, el.props.autoComplete]);
  expect(labels).toEqual([
    ["Current password", "current-password"],
    ["New password", "new-password"],
    ["Confirm new password", "new-password"],
  ]);
});

it("Suggest fills New and Confirm with the same password and leaves Current alone", async () => {
  await render(<ChangePasswordForm />);
  await fireEvent.changeText(field("Current password"), "old-Password-1");
  await fireEvent.press(screen.getByText("Suggest a strong password"));
  const next = field("New password").props.value as string;
  expect(next).toHaveLength(16);
  expect(field("Confirm new password").props.value).toBe(next);
  expect(field("Current password").props.value).toBe("old-Password-1");
  // Shown (the eye is on) so it can be read.
  expect(field("New password").props.secureTextEntry).toBe(false);
});

it("shows Passwords don't match, a wrong current password in red, then success", async () => {
  await render(<ChangePasswordForm />);
  await fireEvent.changeText(field("Current password"), "wrong-one");
  await fireEvent.changeText(field("New password"), "brand-New-Pass-2");
  await fireEvent.changeText(field("Confirm new password"), "brand-New-Pass-3");
  expect(screen.getByText("Passwords don’t match.")).toBeTruthy();

  await fireEvent.changeText(field("Confirm new password"), "brand-New-Pass-2");
  await fireEvent.press(
    screen.getByRole("button", { name: "Change password" }),
  );
  const wrong = await screen.findByText("Current password is incorrect");
  expect(wrong.props.style).toMatchObject({
    color: buildTheme(appColors[0][1], false, false).dangerText,
  });
  expect(mockPassword).toBe("old-Password-1");

  await fireEvent.changeText(field("Current password"), "old-Password-1");
  await fireEvent.press(
    screen.getByRole("button", { name: "Change password" }),
  );
  expect(await screen.findByText("Password changed successfully")).toBeTruthy();
  expect(mockPassword).toBe("brand-New-Pass-2");
  for (const label of [
    "Current password",
    "New password",
    "Confirm new password",
  ])
    expect(field(label).props.value).toBe("");
});

it("success messages are green and go away after about 3 seconds", async () => {
  jest.useFakeTimers();
  await render(<AccountPage />);
  await fireEvent.changeText(field("First name"), "Chloé");
  await fireEvent.changeText(field("Last name"), "Li");
  await fireEvent.press(screen.getByRole("button", { name: "Save name" }));
  const ok = await screen.findByText("Name saved successfully");
  expect(ok.props.style).toMatchObject({ color: "#1E7B34" });
  expect(useFlow.getState().cloudUser).toMatchObject({
    firstName: "Chloé",
    lastName: "Li",
  });
  expect(successMs).toBe(3000);
  await act(async () => {
    jest.advanceTimersByTime(successMs + 10);
  });
  expect(screen.queryByText("Name saved successfully")).toBeNull();
});

it("shows the real save error in red under the name fields", async () => {
  mockNameColumns = false;
  await render(<AccountPage />);
  await fireEvent.changeText(field("First name"), "Chloé");
  await fireEvent.press(screen.getByRole("button", { name: "Save name" }));
  const error = await screen.findByText(session.nameColumnsMissing);
  expect(error.props.style).toMatchObject({ color: "#B71C1C" });
});

it("Username saved successfully shows in green", async () => {
  await render(<AccountPage />);
  await fireEvent.changeText(field("Username"), "new_name");
  // The availability check runs after a short pause.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 450));
  });
  await fireEvent.press(screen.getByRole("button", { name: "Save username" }));
  const ok = await screen.findByText("Username saved successfully");
  expect(ok.props.style).toMatchObject({ color: "#1E7B34" });
});

it("the success green reads at 4.5:1 on every app color's surfaces, light and dark", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  for (const [, hex] of appColors)
    for (const dark of [false, true]) {
      const t = buildTheme(hex, false, dark);
      for (const bg of [t.surface, t.background])
        expect([hex, dark, bg, ratio(t.successText, bg) >= 4.5]).toEqual([
          hex,
          dark,
          bg,
          true,
        ]);
    }
  expect(buildTheme(appColors[0][1], false, false).successText).toBe("#1E7B34");
});

it("StatusNote shows nothing without a message", async () => {
  await render(<StatusNote status={null} />);
  expect(screen.toJSON()).toBeNull();
});
