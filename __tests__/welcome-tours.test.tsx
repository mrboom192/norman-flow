import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import Welcome from "../src/app/welcome";
import { CoachTour } from "../src/components/CoachTour";
import { detailedTourIntro, tourSteps, guestAccess, tourStepsFor } from "../src/config/tours";
import { useFlow } from "../src/store/useFlow";

jest.mock("expo-router", () => ({
  router: { dismissTo: jest.fn(), navigate: jest.fn() },
  usePathname: () => "/menu",
  useGlobalSearchParams: () => ({}),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: require("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: require("react").createContext(null),
}));
jest.mock("../src/components/Sheet", () => ({ Sheet: () => null }));
jest.mock("../src/components/tourTargets", () => ({
  onTourTargetChange: () => () => {},
  getTourTarget: () => ({
    view: {
      measureInWindow: (callback: (...bounds: number[]) => void) =>
        callback(20, 100, 100, 100),
    },
  }),
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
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

beforeEach(() => {
  jest.clearAllMocks();
  useFlow.setState({ welcomeSeen: false, tour: null });
});

it.each(["short", "detailed", "presentation"] as const)(
  "starts the selected %s tour from the first stop",
  async (mode) => {
    await render(<Welcome />);
    await fireEvent.press(
      screen.getByRole("button", { name: `Start ${mode} tour` }),
    );
    if (mode === "detailed") {
      // The detailed tour explains itself first: Start tour / Cancel.
      expect(screen.getByText(detailedTourIntro)).toBeTruthy();
      expect(useFlow.getState().tour).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Start tour" }));
    }
    expect(useFlow.getState()).toMatchObject({
      welcomeSeen: true,
      tour: { mode, step: 0 },
    });
    expect(router.dismissTo).toHaveBeenCalledWith("/");
  },
);

it("finishing either tour from the Menu tab returns to Home", async () => {
  useFlow.setState({
    tour: { mode: "short", step: tourSteps.short.length - 1 },
  });
  await render(<CoachTour />);
  await fireEvent.press(
    await screen.findByRole(
      "button",
      { name: "Finish tour" },
      { timeout: 8000 },
    ),
  );
  expect(useFlow.getState().tour).toBeNull();
  expect(useFlow.getState().tourResume).toBeNull();
  expect(router.navigate).toHaveBeenCalledWith("/");
});

it("finishes mid-way, remembers the step, and jumps from the step list", async () => {
  const mode = "detailed";
  // A guest's tour: the steps that need an account are left out.
  const guestSteps = tourStepsFor(mode, guestAccess);
  const step = guestSteps.findIndex((s) => s.route === "/menu");
  useFlow.setState({ tour: { mode, step }, tourResume: null });
  await render(<CoachTour />);
  // The card waits for its highlight (none is registered in this test, so
  // it shows after the wait).
  const counter = await screen.findByRole(
    "button",
    { name: new RegExp(`step ${step + 1} of ${guestSteps.length}`) },
    { timeout: 8000 },
  );
  expect(
    screen.getByText(`Step ${step + 1} of ${guestSteps.length}`),
  ).toBeTruthy();
  // The counter lists every step by name; tapping one jumps there.
  await fireEvent.press(counter);
  const target = guestSteps.length - 1;
  await fireEvent.press(
    screen.getByRole("button", {
      name: `Go to step ${target + 1}: ${guestSteps[target].title}`,
    }),
  );
  expect(useFlow.getState().tour).toEqual({ mode, step: target });
  useFlow.setState({ tour: { mode, step } });
  await fireEvent.press(
    await screen.findByRole(
      "button",
      { name: "Finish tour" },
      { timeout: 8000 },
    ),
  );
  expect(useFlow.getState().tour).toBeNull();
  expect(useFlow.getState().tourResume).toEqual({ mode, step });
});
