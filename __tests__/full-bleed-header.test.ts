// The header color must reach the top edge behind the iPhone's status bar
// (Safari and the installed app). See "Full-bleed header" in AGENTS.md.
import { expect, it } from "@jest/globals";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

it("keeps the page drawing under the status bar with a header-colored theme", () => {
  const html = read("src/app/+html.tsx");
  expect(html).toMatch(/viewport-fit=cover/);
  expect(html).toMatch(
    /apple-mobile-web-app-status-bar-style"\s+content="black-translucent"/,
  );
  expect(html).toMatch(/name="theme-color"/);
  const chrome = read("src/services/webApp.web.ts");
  expect(chrome).toMatch(/theme-color/);
  expect(chrome).toMatch(/--nf-top/);
});

it("paints the status-bar area with a fixed, solid strip sized by the safe area", () => {
  const css = read("src/services/webApp.css");
  const rule = css.slice(css.indexOf("body::before"));
  expect(rule).toMatch(/position:\s*fixed/);
  expect(rule).toMatch(
    /height:\s*var\(--nf-safe-top,\s*env\(safe-area-inset-top/,
  );
  expect(rule).toMatch(/background-color:\s*var\(--nf-top/);
});

it("pads every header with the CSS safe area on the web", () => {
  for (const file of [
    "src/app/(tabs)/_layout.tsx",
    "src/components/InfoPage.tsx",
    "src/components/StatusBarBackdrop.tsx",
  ])
    expect([file, /safeTop\(/.test(read(file))]).toEqual([file, true]);
  expect(read("src/components/safeTop.ts")).toMatch(/env\(safe-area-inset-top/);
});

it("puts no blur, gradient or translucent layer at the top of the app", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory()
        ? walk(p)
        : /\.(tsx?|css)$/.test(name)
          ? [p]
          : [];
    });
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

it("paints the page behind the app navy, never the light content color", () => {
  const css = read("src/services/webApp.css");
  expect(css).toMatch(/html,\s*body\s*\{\s*background-color:\s*#263577;/);
  expect(read("src/app/+html.tsx")).toMatch(
    /html,body\{background-color:#263577\}/,
  );
  const chrome = read("src/services/webApp.web.ts");
  expect(chrome).toMatch(/document\.body\.style\.backgroundColor = themeColor/);
  expect(chrome).toMatch(/root\.style\.backgroundColor = themeColor/);
  expect(chrome).not.toMatch(/backgroundColor = background/);
});

it("gives every screen without a header band the navy safe-area band", () => {
  for (const file of [
    "src/app/welcome.tsx",
    "src/app/import.tsx",
    "src/app/diagnostics.tsx",
    "src/app/videos.tsx",
    "src/app/layers.tsx",
    "src/app/search.tsx",
    "src/app/data/[topic].tsx",
    "src/app/_layout.tsx",
  ]) {
    const text = read(file);
    expect([file, /<SafeTopBand \/>/.test(text)]).toEqual([file, true]);
    // A light SafeAreaView must not pad the top itself.
    expect([file, /edges=\{\[[^\]]*"top"/.test(text)]).toEqual([file, false]);
  }
  // No screen uses a SafeAreaView that pads the top with the light background.
  const screens = execSync("git ls-files src/app", {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter((f) => f.endsWith(".tsx"));
  for (const file of screens) {
    const text = read(file);
    const bare = /<SafeAreaView\s+style=/.test(text);
    expect([file, bare]).toEqual([file, false]);
  }
});
