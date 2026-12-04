// The tours flow one screen at a time: every step's page exists, every
// highlight is registered on that page (its screen file or a component it
// renders), steps on the same screen are grouped together, the
// one-term-at-a-time steps are replaced by a single Glossary step, and
// guests and non-admins never get steps they can't use.
import { describe, expect, it } from "@jest/globals";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { TourContext } from "../src/analysis/tourContext";
import {
  type TourMode,
  tourModesFor,
  tourNames,
  tourSteps,
  tourStepsFor,
} from "../src/config/tours";

const app = join(__dirname, "../src/app");
const modes = Object.keys(tourSteps) as TourMode[];

/** The screen file for a route. */
function screenFile(route: string) {
  const tabs: Record<string, string> = {
    "/": "(tabs)/index.tsx",
    "/ranks": "(tabs)/ranks.tsx",
    "/chat": "(tabs)/chat.tsx",
    "/menu": "(tabs)/menu.tsx",
    "/section/settings": "section/[group].tsx",
    "/section/update": "section/[group].tsx",
    "/data/segments": "data/[topic].tsx",
    "/data/collisions": "data/[topic].tsx",
  };
  const candidates = tabs[route]
    ? [tabs[route]]
    : route.startsWith("/section/")
      ? ["section/[group].tsx"]
      : route.startsWith("/data/")
        ? ["data/[topic].tsx"]
    : [`${route.slice(1)}.tsx`, `${route.slice(1)}/index.tsx`];
  return candidates.map((f) => join(app, f)).find((f) => existsSync(f));
}

/** A file and the local files it imports, a few levels deep. */
function fileTree(file: string, depth = 4, seen = new Set<string>()) {
  if (seen.has(file) || depth < 0) return seen;
  seen.add(file);
  const text = readFileSync(file, "utf8");
  for (const [, spec] of text.matchAll(/from "(\.{1,2}\/[^"]+)"/g)) {
    const base = resolve(dirname(file), spec);
    const found = [
      `${base}.tsx`,
      `${base}.ts`,
      `${base}.web.tsx`,
      join(base, "index.tsx"),
    ].find((f) => existsSync(f));
    if (found && found.includes("/src/")) fileTree(found, depth - 1, seen);
  }
  return seen;
}

/** Whether a highlight id is registered on a route's screen. */
function registeredOn(route: string, target: string) {
  const file = screenFile(route);
  if (!file) return false;
  const pattern = new RegExp(
    `useTourTarget\\(\\s*"${target}"|TourSpot id="${target}"|"${target}"${
      // Data layers registers one per layer card: `layer-${layer}`.
      target.startsWith("layer-") ? "|`layer-\\$\\{layer\\}`" : ""
    }`,
  );
  // Tab screens also have the tab bar (the tabs layout) around them.
  const files = fileTree(file);
  if (file.includes("(tabs)")) fileTree(join(app, "(tabs)/_layout.tsx"), 4, files);
  return [...files]
    .filter((f) => !f.endsWith("tourTargets.ts") && !f.includes("config/tours"))
    .some((f) => pattern.test(readFileSync(f, "utf8")));
}

describe.each(modes)("the %s tour", (mode) => {
  const steps = tourSteps[mode];

  it("goes to pages that exist, and highlights things on them", () => {
    const missing = steps.flatMap((s) => [
      ...(screenFile(s.route) ? [] : [`${s.title}: no page ${s.route}`]),
      ...(s.target && !registeredOn(s.route, s.target)
        ? [`${s.title}: ${s.target} isn't on ${s.route}`]
        : []),
    ]);
    expect(missing).toEqual([]);
  });

  it("keeps each screen's steps together (no jumping back)", () => {
    // The presentation tour follows the team's presentation order instead
    // (it returns to the map for search, and to Home at the end).
    if (mode === "presentation") return;
    // Checked as each person takes it (a guest gets the sample of an admin
    // screen where an admin gets the real one).
    for (const who of [{ signedIn: false, admin: false }, { signedIn: true, admin: false }, { signedIn: true, admin: true }]) {
    const steps = tourStepsFor(mode, who);
    // The detailed tour is in sections (Home, Map, Rankings…): screens stay
    // together within a section, and a later section may revisit a screen.
    let left = new Set<string>();
    const back: string[] = [];
    steps.forEach((s, i) => {
      if (s.section !== steps[i - 1]?.section) left = new Set<string>();
      const prev = steps[i - 1]?.section === s.section ? steps[i - 1]?.route : undefined;
      if (prev && prev !== s.route) left.add(prev);
      // Coming back to Home for the last "That's the tour" step is fine.
      if (left.has(s.route) && i !== steps.length - 1)
        back.push(`${i + 1}. ${s.title} (${s.route})`);
    });
    expect(back).toEqual([]);
    }
  });

  it("has no one-term-at-a-time steps, and at most one Glossary step", () => {
    const termSteps = steps.filter((s) =>
      /explained|^capacity \(los e\)|^the combined score/i.test(s.title),
    );
    expect(termSteps.map((s) => s.title)).toEqual([]);
    const glossary = steps.filter((s) => s.route === "/about/glossary");
    expect(glossary.length).toBeLessThanOrEqual(1);
  });
});

it("puts one Glossary step in the detailed tour", () => {
  for (const mode of ["detailed"] as const) {
    const glossary = tourSteps[mode].filter((s) => s.title === "The Glossary");
    expect(glossary).toHaveLength(1);
    expect(glossary[0]).toMatchObject({
      route: "/about/glossary",
      target: "glossary-search",
      body: "Not sure what V/C, LOS E, collisions or the combined score mean? The Glossary explains every term in plain words.",
    });
  }
});

it("follows the team's presentation order, with the right highlights", () => {
  expect(
    tourSteps.presentation.map((s) => [s.route, s.target ?? "(none)", s.title]),
  ).toEqual([
    ["/", "home-data", "The big picture"],
    ["/", "home-map", "Every segment, by ward"],
    ["/search", "map-layers", "The full map"],
    ["/search", "map-card", "Tap a segment"],
    ["/search", "map-search", "Search"],
    ["/ranks", "ranks-wards", "Rankings"],
    ["/section/update", "menu-update", "Add new data"],
    ["/tour-admin", "demo-update", "Add new data"],
    ["/section/update", "update-fixformat", "Fix file format"],
    ["/tour-admin", "demo-fixformat-row", "Fix file format"],
    ["/tour-admin", "demo-import-preview", "What happens when you import"],
    ["/section/update", "update-restore", "Restore official rankings"],
    ["/tour-admin", "demo-restore", "Restore official rankings"],
    ["/menu", "menu-account", "Account"],
    ["/menu", "menu-feedback", "Send feedback to the City"],
    ["/tour-admin", "demo-inbox-list", "The City’s inbox"],
    ["/section/settings", "watch-line-settings", "Watch line"],
    ["/tour-admin", "demo-watch-line", "Watch line"],
    ["/account", "finalize-data", "Finalize data"],
    ["/tour-admin", "demo-finalize", "Finalize data"],
    ["/chat", "chat-questions", "The Chatbot"],
  ]);
  expect(tourNames.presentation).toBe("Presentation tour");
  expect(tourModesFor({ signedIn: false, admin: false })[0]).toBe("presentation");
});

it("shows the chatbot once in the presentation tour, last", () => {
  for (const access of [
    { signedIn: false, admin: false },
    { signedIn: true, admin: false },
    { signedIn: true, admin: true },
  ]) {
    const steps = tourStepsFor("presentation", access);
    expect(steps.filter((s) => /chat/i.test(`${s.route} ${s.target} ${s.title}`))).toHaveLength(1);
    expect(steps.at(-1)!.title).toBe("The Chatbot");
    expect(steps.at(-1)!.body).toBe(
      "Ask about the data, or how to find something in the app. Try a suggested question.",
    );
    for (const gone of ["How a score is calculated", "App color, font and text size", "Dark mode and colorblind colors", "Ask the chatbot", "Ward 7", "A road’s page", "Lanes", "Crashes by year", "Police-recorded reasons", "Share and Compare", "Downloads"])
      expect(steps.map((s) => s.title)).not.toContain(gone);
  }
  // Everyone sees the same steps and count (samples for non-admins).
  expect(tourStepsFor("presentation", { signedIn: false, admin: false })).toHaveLength(16);
  expect(tourStepsFor("presentation", { signedIn: true, admin: false })).toHaveLength(16);
  expect(tourStepsFor("presentation", { signedIn: true, admin: true })).toHaveLength(16);
  // Rankings merges the old Rankings and Ward 7 steps; it doesn't name the ward.
  const rankings = tourSteps.presentation.find((s) => s.title === "Rankings")!;
  expect(rankings.body).toBe(
    "All 24 lists are here: pick a ward on the left, then V/C ratio, Collisions or Combined on the right. Every row shows its status and V/C.",
  );
  // Search follows Tap a segment on the same page, so the map stays mounted.
  const order = tourSteps.presentation.map((s) => s.title);
  expect(order.indexOf("Search")).toBe(order.indexOf("Tap a segment") + 1);
  expect(tourSteps.presentation[order.indexOf("Search")].route).toBe("/search");
});

it("follows one road and one ward through the presentation tour", () => {
  const ctx = { storyRoadId: "LINDSEY ST | 03" } as TourContext;
  const steps = tourSteps.presentation;
  for (const s of steps.filter((x) => x.route === "/road"))
    expect(s.params?.(ctx)).toEqual({ id: "LINDSEY ST | 03" });
  expect(steps.find((s) => s.title === "Tap a segment")!.setup?.(ctx)).toEqual({
    selected: "LINDSEY ST | 03",
  });
  for (const title of ["Rankings"])
    expect(steps.find((s) => s.title === title)!.setup?.(ctx)).toMatchObject({ ward: 7 });
  // Search highlights the search bar; nothing is typed into it.
  expect(steps.find((s) => s.title === "Search")!.searchDemo).toBeUndefined();
  // Everyone sees every admin tool, in the same order: admins on the real
  // screens, everyone else on read-only samples. Same titles, same count.
  const guest = tourStepsFor("presentation", { signedIn: false, admin: false });
  const user = tourStepsFor("presentation", { signedIn: true, admin: false });
  const admin = tourStepsFor("presentation", { signedIn: true, admin: true });
  const titles = (x: typeof guest) => x.map((s) => s.title);
  expect(titles(guest)).toEqual(titles(admin));
  expect(titles(user)).toEqual(titles(admin));
  expect(titles(guest)).toEqual(
    expect.arrayContaining(["Add new data", "Fix file format", "What happens when you import", "Restore official rankings", "The City’s inbox", "Watch line", "Finalize data"]),
  );
  // "Open a report" left the Presentation tour (December 3, 2026); the
  // Detailed tour keeps it. After the inbox comes the watch line, for everyone.
  for (const seen of [guest, user, admin]) {
    expect(titles(seen)).not.toContain("Open a report");
    const i = titles(seen).indexOf("The City’s inbox");
    // Step 13 is the inbox, step 14 the watch line.
    expect([i + 1, i + 2, seen[i + 1].title, seen.length]).toEqual([13, 14, "Watch line", 16]);
  }
  expect(admin[13].route).toBe("/section/settings");
  expect(guest[13].route).toBe("/tour-admin");
  expect(tourSteps.detailed.some((s) => s.title === "Open a report" && s.target === "demo-report")).toBe(true);
  expect(guest.filter((s) => s.route === "/tour-admin").map((s) => s.target)).toEqual([
    "demo-update",
    "demo-fixformat-row",
    "demo-import-preview",
    "demo-restore",
    "demo-inbox-list",
    "demo-watch-line",
    "demo-finalize",
  ]);
  expect(admin.filter((s) => s.route === "/tour-admin").map((s) => s.target)).toEqual([
    "demo-import-preview",
    "demo-inbox-list",
  ]);
  expect(admin.map((s) => s.target)).toEqual(
    expect.arrayContaining(["menu-update", "update-restore", "watch-line-settings", "finalize-data"]),
  );
  // Non-admins never get a real admin page in any tour; other tours have no samples.
  for (const who of [{ signedIn: false, admin: false }, { signedIn: true, admin: false }])
    for (const mode of ["presentation", "short", "detailed"] as const) {
      const seen = tourStepsFor(mode, who);
      expect(seen.some((x) => /^\/(inbox|section\/update|import)/.test(x.route))).toBe(false);
      // Sample screens only in the Presentation and Detailed tours.
      if (mode === "short") expect(seen.some((x) => x.route === "/tour-admin")).toBe(false);
    }
  // The real inbox (real people's names and emails) is never opened.
  expect(steps.some((s) => s.route.startsWith("/inbox"))).toBe(false);
  // Never Demo reset, Sign out or the whole Admin section.
  expect(steps.map((s) => s.target)).not.toEqual(
    expect.arrayContaining(["settings-admin"]),
  );
});

it("skips account steps for guests and admin steps for non-admins", () => {
  const guest = { signedIn: false, admin: false };
  const user = { signedIn: true, admin: false };
  const admin = { signedIn: true, admin: true };
  for (const mode of modes) {
    expect(
      tourStepsFor(mode, guest).some((s) => s.needs && s.needs !== "notAdmin"),
    ).toBe(false);
    expect(tourStepsFor(mode, user).some((s) => s.needs === "admin")).toBe(
      false,
    );
  }
  expect(tourStepsFor("detailed", guest).map((s) => s.title)).not.toContain(
    "Your chats",
  );
  expect(tourStepsFor("detailed", user).map((s) => s.title)).toContain(
    "Your chats",
  );
  expect(tourModesFor(user)).not.toContain("admin");
  expect(tourModesFor(admin)).toContain("admin");
  expect(tourStepsFor("admin", user)).toEqual([]);
  expect(tourStepsFor("admin", admin).length).toBeGreaterThan(0);
});

it("says where it's going when it changes screens", () => {
  const moves = ["detailed", "short"] as const;
  for (const mode of moves) {
    const steps = tourSteps[mode];
    const firstOn = (route: string) => steps.find((s) => s.route === route);
    for (const route of ["/ranks", "/search", "/chat"]) {
      const body = firstOn(route)?.body;
      expect([mode, route, typeof body === "string" ? body : ""]).toEqual([
        mode,
        route,
        expect.stringMatching(/^Now (on|the)/),
      ]);
    }
  }
});

it("sample screens open only while the Presentation or Detailed tour runs; the inbox page says Admins only", () => {
  const { readFileSync } = require("node:fs");
  const demo = readFileSync("src/app/tour-admin.tsx", "utf8");
  expect(demo).toMatch(/s\.tour\?\.mode === "presentation" \|\| s\.tour\?\.mode === "detailed"/);
  expect(demo).toMatch(/if \(!allowed\) return null;/);
  expect(demo).toMatch(/router\.replace\("\/menu"\)/);
  // Made-up data only: nothing from the server.
  expect(demo).not.toMatch(/supabase|listFeedback|getFeedback|services\/feedback|officialData|finalizeData|makeOfficial/i);
  const gate = readFileSync("src/components/AdminOnly.tsx", "utf8");
  expect(gate).toMatch(/Admins only\./);
  expect(gate).toMatch(/router\.replace\("\/menu"\)/);
  for (const f of ["src/app/inbox/index.tsx", "src/app/inbox/[id].tsx"])
    expect(readFileSync(f, "utf8")).toMatch(/<AdminOnly title=/);
});
