// The map says so when it can't load and offers Retry; the app doesn't
// advertise screen reader or keyboard support anywhere.
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { MapLoadError } from "../src/components/MapLoadError";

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

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

it("shows “Map couldn’t load. Check your connection.” with Retry", async () => {
  const onRetry = jest.fn();
  await render(<MapLoadError onRetry={onRetry} />);
  expect(
    screen.getByText("Map couldn’t load. Check your connection."),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it("shows it in the full map and the Home map card, and Retry reloads the script", () => {
  expect(read("src/components/RoadMap.tsx")).toMatch(
    /<MapLoadError onRetry=\{retryBasemap\} \/>/,
  );
  expect(read("src/components/MapPreviewCard.tsx")).toMatch(/<MapLoadError/);
  // A failed Google Maps load is forgotten so Retry tries again.
  expect(read("src/components/GoogleBasemap.tsx")).toMatch(
    /if \(!authorizationFailed\) api = undefined;/,
  );
});

it("doesn't advertise screen reader or keyboard-only support", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  const claim =
    /(works|work) with screen readers|VoiceOver, Narrator|keyboard-only navigation|screen reader support/i;
  const files = [
    ...walk(join(root, "src")),
    ...walk(join(root, "proxy/src")),
    join(root, "docs/TEST-LIST.md"),
  ].filter((f) => /\.(tsx?|json|md|js)$/.test(f));
  for (const f of files) {
    const text = readFileSync(f, "utf8")
      // Code comments may describe accessibility code; only shown text counts.
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect([f.replace(root, ""), claim.test(text)]).toEqual([
      f.replace(root, ""),
      false,
    ]);
  }
});
