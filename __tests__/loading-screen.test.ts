// The loading screen shows one full wing flap, then opens the app as soon as
// the data is ready; with Reduce motion, the still horse briefly.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FLAP_MS, fullFlapMs } from "../src/components/flapTiming";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("waits exactly one full flap (up and back down), not longer", () => {
  expect(fullFlapMs).toBe(FLAP_MS * 2);
  expect(fullFlapMs).toBeLessThan(1500);
  const layout = read("src/app/_layout.tsx");
  expect(layout).toMatch(/const splashMinimumMs = fullFlapMs;/);
  // Held only until the flap is done and the data is ready.
  expect(layout).toMatch(/const holdSplash = !appReady \|\| !minimumShown;/);
  expect(layout).toMatch(/reducedMotion \? splashReducedMs : splashMinimumMs/);
  expect(layout).not.toMatch(/3000|setSkipped/);
  expect(read("src/components/FlappingPegasus.tsx")).toMatch(
    /import \{ FLAP_MS \} from "\.\/flapTiming"/,
  );
});
