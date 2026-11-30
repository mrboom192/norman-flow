// The header color must reach the top edge behind the iPhone's status bar
// (Safari and the installed app). See "Full-bleed header" in AGENTS.md.
import { expect, it } from "@jest/globals";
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
  expect(rule).toMatch(/height:\s*env\(safe-area-inset-top/);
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
