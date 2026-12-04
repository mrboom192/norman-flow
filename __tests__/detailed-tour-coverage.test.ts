// The Detailed tour covers every page and every Menu row. Adding a page in
// src/app, a Menu item (a `key:` in MenuScreen's entries) or a Menu group
// without a Detailed tour step that opens it or lists it in `covers` fails
// here. Steps are grouped into the named sections, in order.
import { expect, it } from "@jest/globals";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { menuGroups } from "../src/config/menuGroups";
import { tourSections, tourSteps, tourStepsFor } from "../src/config/tours";

const app = join(__dirname, "../src/app");
const steps = tourSteps.detailed;

/**
 * Routes with no tour step, on purpose. Add a page here only with a reason.
 */
const notInTour: Record<string, string> = {
  "/_layout": "the root layout, not a page",
  "/(tabs)/_layout": "the tab bar layout, not a page",
  "/+html": "the web page shell",
  "/+not-found": "only shown for a wrong address",
  "/tour-admin": "the tours' own sample screens",
  "/reset-password": "only opened from a password reset email",
  "/qr": "the presentation QR code, kept out of the app on purpose",
};

function routeFiles(dir = app): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return routeFiles(p);
    return /\.tsx$/.test(f) ? [p] : [];
  });
}

/** "src/app/(tabs)/ranks.tsx" → "/(tabs)/ranks"; "about/index" → "/about". */
const fileRoute = (file: string) =>
  `/${relative(app, file).replace(/\.tsx$/, "").replace(/\/index$/, "").replace(/^index$/, "")}`;

/** The URL a route file serves ((tabs) and other groups aren't in the URL). */
const urlPattern = (route: string) =>
  new RegExp(
    `^${route
      .replace(/\/\([^)]+\)/g, "")
      .replace(/\[[^\]]+\]/g, "[^/]+")
      .replace(/^$/, "/")}$`,
  );

const covered = new Set(
  steps.flatMap((s) => [s.route, ...(s.covers ?? [])]),
);
const coveredPaths = [...covered].filter((c) => c.startsWith("/"));

it("has a step for every page", () => {
  const missing = routeFiles()
    .map(fileRoute)
    .filter((r) => !(r in notInTour))
    .filter((r) => {
      // A dynamic page counts as itself (covers: ["/inbox/[id]"]) or any
      // real path it serves (route: "/data/segments").
      const url = urlPattern(r);
      const plain = r.replace(/\/\([^)]+\)/g, "") || "/";
      return !coveredPaths.some((p) => p === plain || url.test(p));
    });
  expect(missing).toEqual([]);
});

it("has a step for every Menu item and Menu group", () => {
  const menu = readFileSync(join(__dirname, "../src/components/MenuScreen.tsx"), "utf8");
  const keys = [...new Set([...menu.matchAll(/\bkey: "([a-zA-Z-]+)"/g)].map((m) => m[1]))];
  expect(keys.length).toBeGreaterThan(40);
  expect(keys.filter((k) => !covered.has(k))).toEqual([]);
  expect(
    menuGroups
      .map((g) => g.id)
      .filter((id) => !covered.has(`group:${id}`) && !covered.has(`/section/${id}`)),
  ).toEqual([]);
});

it("groups every step into the named sections, in order, with no section split up", () => {
  expect(tourSections).toEqual([
    "Home",
    "Map",
    "Rankings",
    "Road page",
    "Search & Chatbot",
    "Data & Updates",
    "Settings & Account",
    "Feedback",
    "Admin tools",
    "Help & About",
  ]);
  expect(steps.every((s) => s.section)).toBe(true);
  const order = steps.map((s) => s.section).filter((s, i, all) => s !== all[i - 1]);
  expect(order).toEqual([...tourSections]);
});

it("every section has steps for guests, accounts and admins alike", () => {
  for (const who of [
    { signedIn: false, admin: false },
    { signedIn: true, admin: false },
    { signedIn: true, admin: true },
  ]) {
    const seen = new Set(tourStepsFor("detailed", who).map((s) => s.section));
    expect([...seen]).toEqual([...tourSections]);
  }
});

it("only opens pages and points at things: no step changes data", () => {
  // Setup can only choose what's shown (a road, a ward, the map view).
  const allowed = new Set(["selected", "ward", "rankCitywide", "mapReset", "mapScopeWard", "mapCrashYear", "rankKind"]);
  const ctx = { topCombinedId: "a", storyRoadId: "b" } as never;
  for (const s of steps)
    for (const key of Object.keys(s.setup?.(ctx) ?? {}))
      expect([s.title, allowed.has(key)]).toEqual([s.title, true]);
});
