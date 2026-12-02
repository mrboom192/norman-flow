// Going back to the map from Layers, a road page, the Filters panel or any
// other screen shows the full map: the stack hides the map screen (display:
// none, 0 × 0) while another screen is on top, so nothing may depend on a
// size measured then, and the entrance animation must not replay or stick.
import { expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Platform, StyleSheet, Text } from "react-native";
import {
  ScreenTransition,
  screenTransitionMs,
} from "../src/components/ScreenTransition";

const src = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("lays the map screen over its whole screen box, phone and desktop", () => {
  const search = src("src/app/search.tsx");
  const roots = search.match(/testID="map-screen"[\s\S]{0,120}/g) ?? [];
  expect(roots).toHaveLength(2);
  for (const root of roots) expect(root).toContain("StyleSheet.absoluteFill");
});

it("never tells Google to resize to 0 × 0 while the map screen is hidden", () => {
  const basemap = src("src/components/GoogleBasemap.tsx");
  const observer = basemap.slice(basemap.indexOf("new ResizeObserver"));
  expect(observer.slice(0, 600)).toMatch(
    /box\.width <= 0 \|\| box\.height <= 0\) return;[\s\S]*trigger\(map\.current, "resize"\)/,
  );
});

it("uses a one-time entrance that leaves no transform once it's done", async () => {
  expect(src("src/components/ScreenTransition.tsx")).not.toMatch(/reanimated|Keyframe/);
  jest.useFakeTimers();
  const os = Platform.OS;
  Object.defineProperty(Platform, "OS", { value: "web", configurable: true });
  try {
    await render(
      <ScreenTransition kind="push">
        <Text>Map</Text>
      </ScreenTransition>,
    );
    const style = () =>
      StyleSheet.flatten(screen.getByTestId("screen-transition").props.style);
    // Fills the screen box absolutely, not through a flex chain.
    expect(style()).toMatchObject({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 });
    await act(async () => {
      jest.advanceTimersByTime(screenTransitionMs + 100);
    });
    expect(style().transform).toBeUndefined();
    expect(style().opacity).toBeUndefined();
    expect(style()).toMatchObject({ position: "absolute", left: 0, right: 0 });
  } finally {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    jest.useRealTimers();
  }
});
