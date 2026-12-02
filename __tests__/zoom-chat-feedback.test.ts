// Map zoom steps (+ / −, double-click, wheel), the pin map's zoom, the
// chatbot's wording, and feedback without video (photos only).
import { expect, it, jest } from "@jest/globals";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  clampZoom,
  doubleTapZoom,
  maxZoom,
  minZoom,
  wheelZoom,
  zoomIn,
  zoomOut,
  zoomStep,
} from "../src/components/mapGlide";
import { tourSteps } from "../src/config/tours";

jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("zooms in and out by one step, within the range", () => {
  expect(zoomStep).toBe(1.4);
  expect(zoomIn(1)).toBeCloseTo(1.4, 10);
  expect(zoomOut(1.4)).toBeCloseTo(1, 10);
  expect(zoomOut(zoomIn(5.356))).toBeCloseTo(5.356, 10);
  expect(zoomIn(maxZoom)).toBe(maxZoom);
  expect(zoomOut(minZoom)).toBe(minZoom);
  expect(clampZoom(0)).toBe(minZoom);
  expect(doubleTapZoom(3)).toBe(6);
  expect(doubleTapZoom(3, true)).toBe(1.5);
});

it("zooms toward the wheel: up zooms in, down zooms out, pinch faster than scroll", () => {
  const notch = { deltaY: -100, deltaMode: 0, ctrlKey: false };
  expect(wheelZoom(2, notch)).toBeGreaterThan(2);
  expect(wheelZoom(2, { ...notch, deltaY: 100 })).toBeLessThan(2);
  // A trackpad pinch (ctrl+wheel) moves 4× as fast per pixel as a scroll.
  const pinch = Math.log(wheelZoom(2, { deltaY: -10, deltaMode: 0, ctrlKey: true }) / 2);
  const scroll = Math.log(wheelZoom(2, { deltaY: -10, deltaMode: 0, ctrlKey: false }) / 2);
  expect(pinch / scroll).toBeCloseTo(4, 6);
  // Lines (Firefox) count as 16 pixels.
  expect(wheelZoom(2, { deltaY: -1, deltaMode: 1, ctrlKey: false })).toBeCloseTo(
    wheelZoom(2, { deltaY: -16, deltaMode: 0, ctrlKey: false }),
    10,
  );
});

it("uses the shared steps on the map, and keeps only the page from scrolling", () => {
  const map = read("src/components/RoadMap.tsx");
  const search = read("src/app/search.tsx");
  expect(search).toContain("setZoom(zoomIn)");
  expect(search).toContain("setZoom(zoomOut)");
  expect(map).toContain('addEventListener("dblclick", onDoubleClick)');
  // While Safari's own pinch runs, its ctrl+wheel copies are ignored.
  expect(map).toMatch(/if \(gesturing\) return;/);
  // A glide still lands if animation frames stall.
  expect(map.match(/glideFallbackMs/g)?.length).toBeGreaterThanOrEqual(2);
  expect(map).not.toMatch(/Math\.min\(zoom \* 1\.4/);
});

it("zooms the pin map around the pin, and keeps taps on the right spot", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { pinView, pinZooms } = require("../src/components/PinPicker") as typeof import("../src/components/PinPicker");
  expect(pinZooms).toEqual([1, 2, 4, 8]);
  expect(pinView(400, 300, 1, 200, 150)).toEqual({ x: 0, y: 0, w: 400, h: 300 });
  // Zoom 4 around (100, 100): a 100 × 75 window centered there.
  expect(pinView(400, 300, 4, 100, 100)).toEqual({ x: 50, y: 62.5, w: 100, h: 75 });
  // Never past the edges.
  expect(pinView(400, 300, 4, 0, 0)).toEqual({ x: 0, y: 0, w: 100, h: 75 });
});

it("uses the new chatbot wording", () => {
  const chat = read("src/app/(tabs)/chat.tsx");
  expect(chat).toContain('"Hi! Ask me about the data or how to find certain things in the app."');
  expect(chat).toContain("Ask about the data or how to find things in the app.");
  expect(chat).toContain('placeholder="Ask about the data or the app…"');
  expect(tourSteps.presentation.find((s) => s.title === "The Chatbot")?.body).toBe(
    "Ask about the data, or how to find something in the app. Try a suggested question.",
  );
});

it("has no video in feedback: photos only, no video storage", () => {
  const files = [
    "src/app/feedback.tsx",
    "src/services/feedback.ts",
    "src/services/feedbackPhotos.web.ts",
    "src/app/inbox/index.tsx",
    "src/app/inbox/[id].tsx",
    ...readdirSync(join(__dirname, "../supabase/migrations")).map(
      (f) => `supabase/migrations/${f}`,
    ),
  ];
  for (const f of files) expect([f, /video/i.test(read(f))]).toEqual([f, false]);
  expect(read("src/services/feedbackLimits.ts")).toMatch(/photos?/i);
});
