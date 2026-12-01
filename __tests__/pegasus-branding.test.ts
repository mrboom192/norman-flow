// The pink-lavender pegasus design: icons, loading screen, welcome card and
// the Chatbot header icon. The tab bar's Chatbot icon is unchanged.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contrast as contrastRatio } from "../src/theme/families";
import { buildTheme } from "../src/theme";
import { appColors } from "../src/theme/palette";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const size = (p: string) => {
  const buf = readFileSync(join(root, p));
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};

it("ships the new icon at every size", () => {
  expect(size("assets/images/icon.png")).toEqual([1024, 1024]);
  for (const [p, s] of [
    ["assets/images/favicon.png", 96],
    ["public/icons/favicon-32.png", 32],
    ["public/icons/icon-192.png", 192],
    ["public/icons/icon-512.png", 512],
    ["public/icons/maskable-192.png", 192],
    ["public/icons/maskable-512.png", 512],
    ["public/icons/apple-touch-icon.png", 180],
    ["public/apple-touch-icon.png", 180],
    ["assets/images/android-icon-background.png", 512],
  ] as const)
    expect([p, size(p)]).toEqual([p, [s, s]]);
  expect(read("public/manifest.webmanifest")).not.toMatch(/\?v=2/);
  expect(read("src/app/+html.tsx")).not.toMatch(/\?v=2/);
  const app = JSON.parse(read("app.json")).expo;
  expect(app.android.adaptiveIcon.backgroundColor).toBe("#D0A2DC");
  expect(app.android.adaptiveIcon.foregroundImage).toBe(
    "./assets/images/android-icon-foreground.png",
  );
});

it("the loading screen uses the tall background, splash color to match, text on a card", () => {
  const startup = read("src/components/StartupScreen.tsx");
  expect(startup).toMatch(/bg-tall\.jpg/);
  expect(startup).toMatch(/resizeMode="cover"/);
  expect(startup).toMatch(/<FlappingPegasus/);
  expect(startup).toMatch(
    /testID="startup-card"[\s\S]{0,200}backgroundColor: c\.surface/,
  );
  const splash = JSON.parse(read("app.json")).expo.plugins.find(
    (p: unknown) => Array.isArray(p) && p[0] === "expo-splash-screen",
  )[1];
  expect(splash.backgroundColor).toBe("#D5A9DE");
  expect(startup).toMatch(/splashBackground = "#D5A9DE"/);
  expect(JSON.parse(read("public/manifest.webmanifest")).background_color).toBe(
    "#D5A9DE",
  );
  // Card text passes 4.5:1 in every app color, light and dark.
  for (const [, hex] of appColors)
    for (const dark of [false, true]) {
      const c = buildTheme(hex, false, dark);
      expect(contrastRatio(c.ink, c.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.muted, c.surface)).toBeGreaterThanOrEqual(4.5);
    }
});

it("the welcome card is the pegasus on pink-lavender, with no street drawing", () => {
  const welcome = read("src/app/welcome.tsx");
  expect(welcome).toMatch(/bg-pink-lavender\.jpg/);
  expect(welcome).toMatch(/aspectRatio: 400 \/ 190/);
  expect(welcome).not.toMatch(/WelcomeScene/);
  expect(read("src/components/Illustrations.tsx")).not.toMatch(
    /WelcomeScene|water tower/i,
  );
});

it("the Chatbot header shows the app icon; the tab bar keeps its pegasus glyph", () => {
  const chat = read("src/app/(tabs)/chat.tsx");
  expect(chat).toMatch(/app-icon-small\.png/);
  expect(chat).toMatch(/height: 44, width: 44, borderRadius: 14/);
  expect(chat).not.toMatch(/PegasusGlyph/);
  expect(read("src/app/(tabs)/_layout.tsx")).toMatch(/PegasusGlyph/);
  expect(size("assets/images/app-icon-small.png")).toEqual([132, 132]);
});
