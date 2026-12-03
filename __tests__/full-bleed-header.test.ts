// The status bar area is always the header color: a solid strip exactly the
// height of the status bar (no blur or gradient), with the header itself
// scrolling away. Headers are flat. Nothing else is pinned at the top. See
// "Solid status bar area and flat headers" in AGENTS.md.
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

it("keeps the status bar area the solid header color", () => {
  const html = read("src/app/+html.tsx");
  expect(html).toMatch(/viewport-fit=cover/);
  expect(html).toMatch(
    /apple-mobile-web-app-status-bar-style"\s+content="black-translucent"/,
  );
  expect(html).toMatch(/name="theme-color" content="#263577"/);
  // Behind the app: the page color, so the bottom safe area has no navy
  // band; the header color is the strip's and (on phone tab screens) the
  // tab bar's.
  expect(html).toMatch(/html,body\{background-color:#EEF0FB\}/);
  const css = read("src/services/webApp.css");
  expect(css).toMatch(/html,\s*body\s*\{\s*background-color:\s*#eef0fb;/i);
  expect(css).toMatch(/html\[data-tabs\],\s*html\[data-tabs\] body\s*\{\s*background-color:\s*var\(--nf-tabbar/);
  // The strip shows only once content scrolls under it.
  expect(css).toMatch(/#nf-status \{[\s\S]*?display: none;[\s\S]*?\}\s*html\[data-scrolled\] #nf-status \{\s*display: block;/);
  // The strip: fixed, solid, exactly the status bar's height.
  // A real element (iOS 26 Safari ignores pseudo-elements for its tint).
  expect(html).toMatch(/<div id="nf-status" aria-hidden="true" \/>/);
  expect(css).not.toMatch(/body::before/);
  const strip = css.slice(css.indexOf("#nf-status {"));
  expect(strip).toMatch(/position:\s*fixed/);
  expect(strip).toMatch(/height:\s*var\(--nf-safe-top, env\(safe-area-inset-top/);
  expect(strip).toMatch(/background-color:\s*var\(--nf-top/);
  // iPhone Safari: at least 12px, so Safari paints a solid status bar.
  expect(css).toMatch(
    /@supports \(-webkit-touch-callout: none\)\s*\{[\s\S]*?--nf-safe-top: max\(env\(safe-area-inset-top, 0px\), 12px\);[\s\S]*?#nf-status\s*\{\s*height:\s*max\(var\(--nf-safe-top, env\(safe-area-inset-top, 0px\)\), 12px\)/,
  );
  const chrome = read("src/services/webApp.web.ts");
  expect(chrome).toMatch(/meta\.content = headerColor/);
  expect(chrome).toMatch(/--nf-top", headerColor/);
  expect(read("src/app/_layout.tsx")).toMatch(
    /syncWebChrome\(c\.statusBar, dark, installedTop, c\.background\)/,
  );
  expect(chrome).toMatch(/root\.style\.backgroundColor = pageColor/);
  expect(read("src/components/StatusBarStrip.tsx")).toMatch(
    /height: insets\.top/,
  );
});

it("pins nothing else at the top and draws flat headers", () => {
  const css = read("src/services/webApp.css");
  // Only the status bar strip is fixed.
  expect(css.match(/position:\s*fixed/g)?.length).toBe(1);
  expect(css).not.toMatch(/position:\s*sticky/);
  for (const file of walk(join(root, "src"))) {
    const text = readFileSync(file, "utf8");
    expect([file, /position:\s*"sticky"/.test(text)]).toEqual([file, false]);
  }
  expect(read("src/components/ui.tsx")).not.toMatch(/overlay\?:/);
  expect(read("src/components/InfoPage.tsx")).not.toMatch(/overlay/);
  // Headers are flat: no rounded bottom corners.
  const ui = read("src/components/ui.tsx");
  const band = ui.slice(ui.indexOf("export function HeaderBand"));
  expect(band.slice(0, 2000)).not.toMatch(/borderBottom(Left|Right)Radius/);
});

it("puts the safe-area navy inside the scrolling header or content", () => {
  const ui = read("src/components/ui.tsx");
  const band = ui.slice(ui.indexOf("export function HeaderBand"));
  expect(band.slice(0, 2000)).toMatch(
    /height: safeTop\(insets\?\.top \?\? 0\)/,
  );
  expect(ui).toMatch(/topBand\?: boolean/);
  expect(read("src/components/safeTop.ts")).toMatch(/env\(safe-area-inset-top/);
  // The tour picker has no navy band: the page color runs up behind the
  // status bar.
  const welcome = read("src/app/welcome.tsx");
  expect(welcome).not.toMatch(/topBand/);
  expect(welcome).toMatch(/<SafeTopBand color=\{c\.background\} \/>/);
  expect(welcome).toMatch(/pageColorTop\(c\.background\)/);
  for (const file of [
    "src/app/import.tsx",
    "src/app/diagnostics.tsx",
    "src/app/data/[topic].tsx",
  ])
    expect([file, /<Screen\s+topBand/.test(read(file))]).toEqual([file, true]);
  // Data layers: the band and title are inside its scroll view.
  const layers = read("src/app/layers.tsx");
  expect(layers.indexOf("<SafeTopBand />")).toBeGreaterThan(
    layers.indexOf("<ScrollView"),
  );
  // Chatbot: the header stays pinned above the messages' scroll view (only
  // the messages scroll); HeaderBand pads it below the status bar.
  const chat = read("src/app/(tabs)/chat.tsx");
  expect(chat.indexOf("<HeaderBand")).toBeLessThan(
    chat.indexOf("<ScrollView\n            ref={scroll}"),
  );
  expect(chat).not.toMatch(/position: "(?:fixed|sticky)"/);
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
