// Direct links and refreshes work on the website: every Menu group page and
// data page has its own HTML file in the static export, any other in-app
// route falls back to the app (Netlify serves real files first), and an
// unknown address shows the app's own "Page not found".
import { expect, it } from "@jest/globals";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { dataPages } from "../src/config/dataPages";
import { menuGroups } from "../src/config/menuGroups";


const app = join(__dirname, "../src/app");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });

it("exports one page per Menu group", () => {
  // The route lists every group that has no page of its own (href).
  const route = readFileSync(join(app, "section/[group].tsx"), "utf8");
  expect(route).toMatch(
    /export function generateStaticParams\(\) \{\s*return menuGroups\.filter\(\(g\) => !g\.href\)\.map\(\(\{ id \}\) => \(\{ group: id \}\)\);/,
  );
  expect(menuGroups.filter((g) => !g.href).map((g) => g.id).sort()).toEqual(
    ["about", "crashes", "data", "findings", "help", "how-it-works", "settings", "update"],
  );
});

it("exports every data page", () => {
  const route = readFileSync(join(app, "data/[topic].tsx"), "utf8");
  expect(route).toMatch(/return dataPages\.map\(\(\{ id \}\) => \(\{ topic: id \}\)\);/);
  expect(dataPages.length).toBeGreaterThan(0);
});

it("lists static params for every dynamic route, except the admin inbox message", () => {
  const dynamic = files(app)
    .filter((f) => /\[[^\]]+\]\.tsx$/.test(f))
    .map((f) => relative(app, f));
  expect(dynamic.sort()).toEqual(["data/[topic].tsx", "inbox/[id].tsx", "section/[group].tsx"]);
  for (const f of dynamic.filter((x) => !x.startsWith("inbox/")))
    expect(readFileSync(join(app, f), "utf8")).toMatch(/export function generateStaticParams\(\)/);
});

it("falls back to the app for any other route, without hiding real files", () => {
  const redirects = readFileSync(join(__dirname, "../public/_redirects"), "utf8");
  // No "!" (force): real files (/landing, /qr, sw.js, icons) are served first.
  expect(redirects.trim()).toBe("/*  /index.html  200");
  // public/ is copied into the export Netlify publishes.
  expect(readFileSync(join(__dirname, "../netlify.toml"), "utf8")).toMatch(/publish = "dist\/netlify"/);
  expect(readFileSync(join(__dirname, "../package.json"), "utf8")).toMatch(/expo export --platform web --output-dir dist\/netlify/);
  expect(existsSync(join(app, "+not-found.tsx"))).toBe(true);
});
