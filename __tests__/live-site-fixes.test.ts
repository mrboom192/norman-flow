// Live-site fixes: Google Maps is never touched by the service worker, the
// Content Security Policy allows Maps and our inline script (by hash, nothing
// looser), the files browsers ask for exist, the map only gives up while it's
// on screen, and the wording/summary fixes.
import { expect, it } from "@jest/globals";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) =>
  readFileSync(join(__dirname, "..", path), "utf8");

it("the service worker skips Google Maps hosts and is a new version", () => {
  const sw = read("public/sw.js");
  expect(sw).toMatch(/const VERSION = "v7";/);
  const host = /const GOOGLE_HOST =\s*(\/.*\/);/.exec(sw)![1];
  // eslint-disable-next-line no-new-func
  const pattern = new Function(`return ${host}`)() as RegExp;
  for (const name of [
    "maps.googleapis.com",
    "maps.gstatic.com",
    "fonts.gstatic.com",
    "khms0.google.com",
    "lh3.ggpht.com",
    "lh3.googleusercontent.com",
  ])
    expect([name, pattern.test(name)]).toEqual([name, true]);
  expect(pattern.test("normanflow.netlify.app")).toBe(false);
  expect(pattern.test("evilgoogleapis.com")).toBe(false);
  // Skipped before anything else can respond to it.
  expect(sw.indexOf("GOOGLE_HOST.test(url.hostname)")).toBeLessThan(
    sw.indexOf("event.respondWith"),
  );
  expect(read("src/services/webApp.web.ts")).toMatch(
    /register\("\/sw\.js", \{ updateViaCache: "none" \}\)/,
  );
});

it("the CSP allows Google Maps and Expo Router's inline script, nothing looser", () => {
  const headers = read("public/_headers");
  const csp = /Content-Security-Policy: (.*)/.exec(headers)![1];
  const hash = createHash("sha256")
    .update("globalThis.__EXPO_ROUTER_HYDRATE__=true;")
    .digest("base64");
  expect(csp).toContain(`'sha256-${hash}'`);
  for (const source of [
    "https://*.googleapis.com",
    "https://*.gstatic.com",
    "https://*.google.com",
    "https://*.ggpht.com",
    "https://*.googleusercontent.com",
  ])
    expect(csp).toContain(source);
  expect(csp).toMatch(/worker-src 'self' blob:/);
  expect(csp).not.toMatch(
    /unsafe-inline|unsafe-eval|script-src[^;]*blob:|\*;|https: /,
  );
});

it("serves the icons and robots file browsers request on their own", () => {
  for (const file of [
    "public/apple-touch-icon.png",
    "public/apple-touch-icon-precomposed.png",
    "public/robots.txt",
  ])
    expect([file, existsSync(join(__dirname, "..", file))]).toEqual([
      file,
      true,
    ]);
});

it("the map gives up only after 12 s on screen, then shows Map couldn't load", () => {
  const basemap = read("src/components/GoogleBasemap.tsx");
  expect(basemap).toMatch(/basemapTimeoutMs = 12_000/);
  expect(basemap).toMatch(/document\.visibilityState !== "visible"/);
  expect(basemap).toMatch(/document\.elementFromPoint/);
  expect(basemap).toMatch(/if \(onScreen\(\)\) waited \+= 1000;/);
  expect(basemap).toMatch(/script\.onerror/);
  expect(read("src/components/RoadMap.tsx")).toMatch(
    /<MapLoadError onRetry=\{retryBasemap\} \/>/,
  );
});

it("the tour picker points to the Tours tile; the Rankings summary gets its own row on phones", () => {
  const welcome = read("src/app/welcome.tsx");
  expect(welcome).toMatch(/the Tours tile in\s+Menu\./);
  expect(welcome).not.toMatch(/Replay/);
  expect(read("src/app/(tabs)/ranks.tsx")).toMatch(
    /desktop\s*\?\s*\{ flexGrow: 1, flexBasis: 110, flexShrink: 1 \}\s*:\s*\{ width: "100%" \}/,
  );
});

it("the basemap shows as soon as Google draws, waits for a real size, and redraws on resize", () => {
  const src = readFileSync(
    join(__dirname, "../src/components/GoogleBasemap.tsx"),
    "utf8",
  );
  // Never hidden while loading: only a failed map is hidden.
  expect(src).toMatch(
    /visibility: status === "unavailable" \? "hidden" : "visible"/,
  );
  expect(src).not.toMatch(/visibility: status === "ready"/);
  // Ready from tilesloaded, idle, or a drawn street tile.
  expect(src).toMatch(/addListener\("tilesloaded", ready\)/);
  expect(src).toMatch(/addListener\("idle"/);
  expect(src).toMatch(/naturalWidth > 0/);
  // Not created in a 0 × 0 box; resized when the box changes.
  expect(src).toMatch(
    /if \(box\.width <= 0 \|\| box\.height <= 0\) return;\s*map\.current = new maps\.Map/,
  );
  expect(src).toMatch(/new ResizeObserver/);
  expect(src).toMatch(/trigger\(map\.current, "resize"\)/);
});
