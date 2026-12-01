// Rankings card, rows and sheets; chat keyboard; Presenting mode removed.
import { expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";

jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("the expanded ranking card has no segment/coordinates line; the road page has it at the bottom", () => {
  const row = read("src/components/SegmentRow.tsx");
  expect(row).not.toMatch(/Start \{s\.start/);
  // Buttons keep their full label with 12px between them.
  expect(row).toMatch(/flexWrap: desktop \? "wrap" : "nowrap",\s*gap: 12,/);
  expect(read("src/components/ui.tsx")).toMatch(/paddingVertical: 10,/);
  const road = read("src/app/road.tsx");
  const coords = road.indexOf('testID="road-coords"');
  expect(coords).toBeGreaterThan(0);
  expect(road.indexOf("</InfoPage>", coords)).toBeGreaterThan(coords);
  expect(road.slice(coords - 200, coords)).toMatch(/muted size=\{12\}/);
});

it("rows keep From → To on one line and the length with the status pill", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { lengthText } = require("../src/components/SegmentRow");
  expect(lengthText(1)).toBe("1.00 mi");
  const row = read("src/components/SegmentRow.tsx");
  expect(row).toMatch(/numberOfLines=\{1\} testID="row-ends"/);
  const pill = row.indexOf("<StatusPill");
  const length = row.indexOf('testID="row-length"');
  expect(length - pill).toBeGreaterThan(0);
  expect(length - pill).toBeLessThan(500);
});

it("phone sheets sit from the top with no transform at rest, so taps land where you see them", () => {
  const css = read("src/components/desktopSheet.css");
  const phone = css.slice(css.indexOf("@media (max-width: 767px)"));
  const rest = phone.slice(0, phone.indexOf(".desktop-sheet-dialog.has-drag"));
  expect(rest).toMatch(/top: var\(--sheet-top, auto\)/);
  expect(rest).not.toMatch(/transform:/);
  expect(read("src/components/Sheet.web.tsx")).toMatch(/visualViewport/);
});

it("the chat keeps measuring the keyboard until it settles", () => {
  const chat = read("src/app/(tabs)/chat.tsx");
  expect(chat).toMatch(/requestAnimationFrame\(settle\)/);
  expect(chat).toMatch(/window\.scrollTo\(0, 0\)/);
});

it("Presenting mode is gone", () => {
  for (const p of [
    "src/store/useFlow.ts",
    "src/components/MenuScreen.tsx",
    "src/components/ui.tsx",
    "src/config/tours.ts",
    "src/config/faq.ts",
    "src/config/appGuide.ts",
  ])
    expect([p, /presenting/i.test(read(p).replace(/Presenting mode was removed[^\n]*\n[^\n]*\n/, ""))]).toEqual([p, false]);
});
