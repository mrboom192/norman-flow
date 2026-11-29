// A state change before the saved state has loaded (such as sign-in becoming
// available at startup) must not overwrite the saved data with defaults.
import { expect, it, jest } from "@jest/globals";

// The first read of the saved state waits until the test releases it.
const mockRelease: { fn: () => void; done: boolean } = {
  fn: () => {},
  done: false,
};
const mockWrites: string[] = [];
const mockSaved = JSON.stringify({
  state: { welcomeSeen: true, textSize: "large", dark: true },
  version: 1,
});
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    // A slow read, like a large saved state in IndexedDB.
    getItem: (key: string) =>
      key !== "norman-flow-v1"
        ? Promise.resolve(null)
        : mockRelease.done
          ? Promise.resolve(mockSaved)
          : new Promise<string>((resolve) => {
              mockRelease.fn = () => {
                mockRelease.done = true;
                resolve(mockSaved);
              };
            }),
    setItem: async (key: string) => {
      mockWrites.push(key);
    },
    removeItem: async () => {},
  },
}));

it("waits for the saved state before saving anything", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useFlow } =
    require("../src/store/useFlow") as typeof import("../src/store/useFlow");
  expect(useFlow.getState().hydrated).toBe(false);
  // Startup starts reading the saved state (src/services/startup.ts)…
  const loading = useFlow.persist.rehydrate();
  // …and sign-in becomes available before that read finishes.
  useFlow.setState({ cloudAvailable: true });
  await new Promise((r) => setTimeout(r, 20));
  expect(mockWrites).toEqual([]);

  mockRelease.fn();
  await loading;
  const state = useFlow.getState();
  expect(state.hydrated).toBe(true);
  // The saved choices survived, and the early change is kept too.
  expect([state.welcomeSeen, state.textSize, state.dark]).toEqual([
    true,
    "large",
    true,
  ]);
  expect(state.cloudAvailable).toBe(true);

  // After loading, changes save normally.
  useFlow.setState({ boldText: true });
  await new Promise((r) => setTimeout(r, 20));
  expect(mockWrites.length).toBeGreaterThan(0);
});
