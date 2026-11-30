// Nothing is pinned at the top of the app. Each screen's header carries the
// navy up behind the phone's status bar and scrolls away with the page; the
// status bar uses dark text over the light page. See "Scrolling headers, no
// pinned top" in AGENTS.md.
import { expect, it } from "@jest/globals";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory()
      ? walk(p)
      : /\.(tsx?|css)$/.test(name)
        ? [p]
        : [];
  });

it("uses a default (dark text) status bar over the light page", () => {
  const html = read("src/app/+html.tsx");
  expect(html).toMatch(/viewport-fit=cover/);
  expect(html).toMatch(
    /apple-mobile-web-app-status-bar-style"\s+content="default"/,
  );
  expect(html).toMatch(/name="theme-color" content="#F4F5FA"/);
  expect(html).toMatch(/html,body\{background-color:#F4F5FA\}/);
  expect(read("src/services/webApp.css")).toMatch(
    /html,\s*body\s*\{\s*background-color:\s*#f4f5fa;/i,
  );
  const chrome = read("src/services/webApp.web.ts");
  expect(chrome).toMatch(/document\.body\.style\.backgroundColor = background/);
  expect(chrome).toMatch(/meta\.content = background/);
});

it("pins nothing at the top: no fixed strip, backdrop or overlay", () => {
  const css = read("src/services/webApp.css");
  expect(css).not.toMatch(/body::before/);
  expect(css).not.toMatch(/position:\s*(fixed|sticky)/);
  for (const file of walk(join(root, "src"))) {
    const text = readFileSync(file, "utf8");
    expect([file, /StatusBarBackdrop|position:\s*"sticky"/.test(text)]).toEqual(
      [file, false],
    );
  }
  // Screen and InfoPage can't draw anything over their scroll area.
  expect(read("src/components/ui.tsx")).not.toMatch(/overlay\?:/);
  expect(read("src/components/InfoPage.tsx")).not.toMatch(/overlay/);
  // The tab layout and InfoPage no longer pad a navy area above the scroll.
  expect(read("src/app/(tabs)/_layout.tsx")).not.toMatch(/safeTop\(/);
  expect(read("src/components/InfoPage.tsx")).not.toMatch(/safeTop\(/);
});

it("puts the safe-area navy inside the scrolling header or content", () => {
  const ui = read("src/components/ui.tsx");
  const band = ui.slice(ui.indexOf("export function HeaderBand"));
  expect(band.slice(0, 2000)).toMatch(
    /height: safeTop\(insets\?\.top \?\? 0\)/,
  );
  expect(ui).toMatch(/topBand\?: boolean/);
  expect(read("src/components/safeTop.ts")).toMatch(/env\(safe-area-inset-top/);
  for (const file of [
    "src/app/welcome.tsx",
    "src/app/import.tsx",
    "src/app/diagnostics.tsx",
    "src/app/videos.tsx",
    "src/app/data/[topic].tsx",
  ])
    expect([file, /<Screen\s+topBand/.test(read(file))]).toEqual([file, true]);
  // Data layers: the band and title are inside its scroll view.
  const layers = read("src/app/layers.tsx");
  expect(layers.indexOf("<SafeTopBand />")).toBeGreaterThan(
    layers.indexOf("<ScrollView"),
  );
  // Chatbot: the header is inside the messages' scroll view.
  const chat = read("src/app/(tabs)/chat.tsx");
  expect(chat.indexOf("<HeaderBand")).toBeGreaterThan(
    chat.indexOf("<ScrollView"),
  );
  // Rankings: the title and toolbar are inside the Screen (scroll content).
  const ranks = read("src/app/(tabs)/ranks.tsx");
  expect(ranks.indexOf("<HeaderBand")).toBeGreaterThan(
    ranks.indexOf("<Screen"),
  );
});

it("never pads the top of a screen with a light SafeAreaView", () => {
  const screens = execSync("git ls-files src/app", {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter((f) => f.endsWith(".tsx"));
  for (const file of screens) {
    const text = read(file);
    expect([file, /<SafeAreaView\s+style=/.test(text)]).toEqual([file, false]);
    expect([file, /edges=\{\[[^\]]*"top"/.test(text)]).toEqual([file, false]);
  }
});

it("puts no blur, gradient or translucent layer at the top of the app", () => {
  for (const file of walk(join(root, "src"))) {
    const text = readFileSync(file, "utf8");
    expect([
      file,
      /backdrop-filter|backdropFilter|BlurView|expo-blur/.test(text),
    ]).toEqual([file, false]);
    expect([file, /linear-gradient|LinearGradient/.test(text)]).toEqual([
      file,
      false,
    ]);
  }
});
