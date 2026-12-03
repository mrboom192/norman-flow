// Clicks through every step of every tour, for a guest, a signed-in person
// and a City admin, with the real tour card: each step's card shows (within
// about 2 s, even when its highlight can't be found), Next moves on, Done on
// the last step closes the tour cleanly. Back, Finish tour, Pause and the
// Resume pill work from any step.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CoachTour, TourResumePill } from "../src/components/CoachTour";
import {
  type TourAccess,
  type TourMode,
  tourModesFor,
  tourStepsFor,
} from "../src/config/tours";
import { useFlow } from "../src/store/useFlow";

// A tiny router: navigate() changes the page CoachTour sees.
let mockLocation: { path: string; params: Record<string, string> } = {
  path: "/",
  params: {},
};
const mockListeners = new Set<() => void>();
jest.mock("expo-router", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useSyncExternalStore } = require("react") as typeof import("react");
  const subscribe = (l: () => void) => {
    mockListeners.add(l);
    return () => mockListeners.delete(l);
  };
  return {
    router: {
      navigate: (href: string | { pathname: string; params?: Record<string, string> }) => {
        mockLocation =
          typeof href === "string"
            ? { path: href, params: {} }
            : { path: href.pathname, params: href.params ?? {} };
        mockListeners.forEach((l) => l());
      },
    },
    usePathname: () => useSyncExternalStore(subscribe, () => mockLocation.path),
    useGlobalSearchParams: () =>
      useSyncExternalStore(subscribe, () => mockLocation.params),
  };
});
jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const roles: [string, TourAccess, object | null][] = [
  ["guest", { signedIn: false, admin: false }, null],
  ["signed in", { signedIn: true, admin: false }, { id: "u1", email: "u@example.test", username: "u1", role: "user" }],
  ["admin", { signedIn: true, admin: true }, { id: "a1", email: "a@example.test", username: "a1", role: "admin" }],
];

beforeEach(() => {
  jest.useFakeTimers();
  mockLocation = { path: "/", params: {} };
  useFlow.setState({ tour: null, tourPaused: null, tourResume: null } as never);
});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
async function show() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <CoachTour />
      <TourResumePill />
    </SafeAreaProvider>,
  );
}
/** Lets the page open and the highlight search give up (about 2 s). */
const wait = () =>
  act(async () => {
    jest.advanceTimersByTime(2600);
  });
const press = (label: string) =>
  act(async () => {
    fireEvent.press(screen.getByText(label));
  });

for (const [role, access, user] of roles)
  for (const mode of tourModesFor(access) as TourMode[]) {
    const steps = tourStepsFor(mode, access);
    it(`clicks through every step of the ${mode} tour (${role})`, async () => {
      useFlow.setState({ cloudUser: user } as never);
      await show();
      await act(async () => useFlow.getState().set({ tour: { mode, step: 0 } }));
      for (const [i, step] of steps.entries()) {
        await wait();
        // Never stuck: every step shows its card with its own title.
        expect([i + 1, screen.queryAllByText(step.title).length > 0]).toEqual([i + 1, true]);
        expect(screen.getByText(`Step ${i + 1} of ${steps.length}`)).toBeTruthy();
        // The step's page is open.
        expect([i + 1, mockLocation.path]).toEqual([i + 1, step.route]);
        await press(i === steps.length - 1 ? "Done" : "Next");
      }
      await wait();
      // Done closes the tour cleanly.
      expect(useFlow.getState().tour).toBeNull();
      expect(screen.queryByText("Finish tour")).toBeNull();
    });
  }

it("goes back, pauses and resumes on the same step, and finishes from any step", async () => {
  useFlow.setState({ cloudUser: null } as never);
  await show();
  await act(async () =>
    useFlow.getState().set({ tour: { mode: "detailed", step: 30 } }),
  );
  await wait();
  await press("Back");
  await wait();
  expect(useFlow.getState().tour).toEqual({ mode: "detailed", step: 29 });
  // Pause: the tour hides and a pill offers to resume the same step.
  await press("Pause");
  await wait();
  expect(useFlow.getState().tour).toBeNull();
  expect(screen.queryByText("Finish tour")).toBeNull();
  expect(screen.getByText("Resume tour (step 30)")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByTestId("tour-resume-pill"));
  });
  await wait();
  expect(useFlow.getState().tour).toEqual({ mode: "detailed", step: 29 });
  expect(screen.getByText("Step 30 of " + tourStepsFor("detailed", roles[0][1]).length)).toBeTruthy();
  // Finish tour closes it from the middle, and Menu can resume it later.
  await press("Finish tour");
  await wait();
  expect(useFlow.getState().tour).toBeNull();
  expect(useFlow.getState().tourResume).toEqual({ mode: "detailed", step: 29 });
});

it("never shows admin-only steps or pages to anyone else", () => {
  const adminRoutes =
    /^\/(?:inbox|import|fix-format|diagnostics|section\/update|about\/(?:excel|colab|downloads|timeline))/;
  for (const access of [roles[0][1], roles[1][1]])
    for (const mode of tourModesFor(access))
      for (const s of tourStepsFor(mode, access))
        expect([mode, s.title, adminRoutes.test(s.route)]).toEqual([mode, s.title, false]);
  // The detailed tour shows admins the real admin screens and everyone else
  // the samples, in the same Admin tools section.
  const adminTools = (who: (typeof roles)[number][1]) =>
    tourStepsFor("detailed", who).filter((s) => s.section === "Admin tools");
  expect(adminTools(roles[2][1]).some((s) => s.needs === "admin")).toBe(true);
  for (const who of [roles[0][1], roles[1][1]]) {
    expect(adminTools(who).length).toBeGreaterThan(0);
    expect(adminTools(who).every((s) => s.route === "/tour-admin" || !s.needs)).toBe(true);
  }
});
