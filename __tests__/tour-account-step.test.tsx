// Presentation tour step 11 ("Account", target menu-account) and step 12
// ("Send feedback to the City", menu-feedback) always have something to
// highlight: the Account row when sign-in is available, else the "Using as a
// guest" line; the Send feedback row in both cases. A highlight that renders
// after the step opened (sign-in becoming known) is found then.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { tourStepsFor } from "../src/config/tours";
import { useFlow } from "../src/store/useFlow";

let mockLocation = { path: "/menu", params: {} as Record<string, string> };
jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    navigate: (href: string | { pathname: string }) => {
      mockLocation = { path: typeof href === "string" ? href : href.pathname, params: {} };
    },
    back: jest.fn(),
    canGoBack: () => true,
  },
  usePathname: () => mockLocation.path,
  useGlobalSearchParams: () => mockLocation.params,
  useLocalSearchParams: () => ({}),
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock("../src/services/cloud/session", () => ({
  checkUsername: async () => "available",
  signOut: jest.fn(async () => {}),
  deleteAccount: jest.fn(async () => {}),
}));
jest.mock("../src/components/Pegasus", () => ({ PegasusMark: () => null }));
jest.mock("../src/services/bundledFiles", () => ({}));
jest.mock("../src/components/WalkthroughVideo", () => ({ TeamWalkthrough: () => null }));
jest.mock("../src/components/motion", () => ({
  ...jest.requireActual<object>("../src/components/motion"),
  FocusFade: ({ children }: { children: ReactNode }) => children,
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }),
);

/* eslint-disable @typescript-eslint/no-require-imports */
const { MenuScreen } = require("../src/components/MenuScreen") as typeof import("../src/components/MenuScreen");
const { CoachTour } = require("../src/components/CoachTour") as typeof import("../src/components/CoachTour");
const { useTourTarget } = require("../src/components/tourTargets") as typeof import("../src/components/tourTargets");
/* eslint-enable @typescript-eslint/no-require-imports */

beforeEach(() => {
  mockLocation = { path: "/menu", params: {} };
  useFlow.setState({ cloudAvailable: true, cloudUser: null, dark: false, tour: null, tourResume: null } as never);
});

/** The mounted views a tour target id is attached to, with their text. */
let container: { queryAll: (p: (n: Node) => boolean) => Node[] };
type Node = { type: unknown; props: Record<string, unknown>; children: (Node | string)[] };
function targetsOf(id: string) {
  return container.queryAll(
    (n) => typeof n.type === "string" && (n.props as { dataSet?: { tourTarget?: string } }).dataSet?.tourTarget === id,
  );
}
const text = (n: Node): string =>
  n.children.map((ch) => (typeof ch === "string" ? ch : text(ch))).join("");

it("steps 11 and 12 are Account and Send feedback, for guests and admins", () => {
  for (const who of [{ signedIn: false, admin: false }, { signedIn: true, admin: true }]) {
    const steps = tourStepsFor("presentation", who);
    expect([steps[10].title, steps[10].route, steps[10].target]).toEqual(["Account", "/menu", "menu-account"]);
    expect([steps[11].title, steps[11].route, steps[11].target]).toEqual(["Send feedback to the City", "/menu", "menu-feedback"]);
  }
});

it.each([
  ["sign-in available (guest)", true, null, /^Account/],
  ["sign-in available (admin)", true, { id: "a", email: "", username: "admin", role: "admin" }, /^Account/],
  ["sign-in not available or still loading", false, null, /^Using as a guest$/],
])("step 11 has exactly one highlight: %s", async (_name, cloudAvailable, cloudUser, expected) => {
  useFlow.setState({ cloudAvailable, cloudUser } as never);
  ({ container } = (await render(<MenuScreen />)) as unknown as { container: typeof container });
  const account = targetsOf("menu-account");
  expect(account).toHaveLength(1);
  expect(text(account[0])).toMatch(expected);
  // Step 12's Send feedback row is always listed.
  const feedback = targetsOf("menu-feedback");
  expect(feedback).toHaveLength(1);
  expect(text(feedback[0])).toMatch(/^Send feedback to the City/);
});

it("the highlight follows sign-in becoming available (the line, then the Account row)", async () => {
  useFlow.setState({ cloudAvailable: false } as never);
  ({ container } = (await render(<MenuScreen />)) as unknown as { container: typeof container });
  expect(text(targetsOf("menu-account")[0])).toBe("Using as a guest");
  await act(async () => useFlow.setState({ cloudAvailable: true } as never));
  expect(targetsOf("menu-account")).toHaveLength(1);
  expect(text(targetsOf("menu-account")[0])).toMatch(/^Account/);
  expect(screen.queryByTestId("menu-guest-line")).toBeNull();
});

// A stand-in for a highlight that renders late: registers a view after `delay`.
function LateTarget({ delay }: { delay: number }) {
  const t = useTourTarget("menu-account");
  useEffect(() => {
    const view = {
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(16, 320, 358, 56),
      measureLayout: () => {},
    };
    const id = setTimeout(() => t.ref(view as never), delay);
    return () => {
      clearTimeout(id);
      t.ref(null);
    };
  }, [t, delay]);
  return null;
}

it("step 11 measures again when its highlight renders after the step opened", async () => {
  jest.useFakeTimers();
  try {
    useFlow.setState({ tour: { mode: "presentation", step: 10 } } as never);
    await render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
      >
        <CoachTour />
        <LateTarget delay={4000} />
      </SafeAreaProvider>,
    );
    // The search gives up after about 2 s: the card shows, nothing highlighted yet.
    await act(async () => {
      jest.advanceTimersByTime(2600);
    });
    expect(screen.getByTestId("tour-card")).toBeTruthy();
    expect(screen.queryByTestId("tour-highlight")).toBeNull();
    // The Account row renders (sign-in became known): it's found and highlighted.
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    const ring = screen.getByTestId("tour-highlight");
    const style = Object.assign({}, ...[ring.props.style].flat()) as { top: number; height: number };
    expect([style.top, style.height]).toEqual([320 - 6 - 3, 56 + 12 + 6]);
  } finally {
    jest.useRealTimers();
  }
});
