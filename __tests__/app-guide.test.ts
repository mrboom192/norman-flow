// The chatbot's app guide must cover every Menu item and map layer, link only
// to real pages, and answer "how do I hide the ward names?" correctly, with an
// "Open Data layers" button that shows the Ward names switch.
import { expect, it } from "@jest/globals";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { appRules, buildChatContext } from "../src/analysis/chatContext";
import { pageLinks } from "../src/analysis/chatLinks";
import { mapLayerInfo } from "../src/analysis/mapLayers";
import { appGuide, appGuideText, guideMatches } from "../src/config/appGuide";
import { kinds, sorts } from "../src/config/rankingOptions";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const plain = (s: string) => s.replace(/[’‘]/g, "'");
const guide = plain(appGuideText(undefined, true));

it("names every Menu item, map layer, ranking type and sort option", () => {
  const titles = [
    ...read("src/components/MenuScreen.tsx").matchAll(/(?<!sub)title: "([^"]+)"/g),
  ].map((m) => plain(m[1]));
  expect(titles.length).toBeGreaterThan(30);
  const missing = titles.filter((t) => !guide.includes(t));
  expect(missing).toEqual([]);
  for (const { label } of Object.values(mapLayerInfo))
    expect(guide).toContain(label);
  for (const k of kinds) expect(guide).toContain(k.label);
  for (const label of Object.values(sorts)) expect(guide).toContain(label);
  for (const words of ["Ward names", "Ward colors", "Opacity", "Border thickness", "Ward focus", "Apply to", "Show status labels", "Save as PDF", "At a glance", "Compare", "Chats", "Restore official rankings", "Tours"])
    expect(guide).toContain(words);
  expect(guide).not.toMatch(/Presenting/);
});

it("links only to pages that exist", () => {
  for (const g of appGuide) {
    if (!g.link) continue;
    const path = g.link.path.split("?")[0];
    const file =
      path === "/"
        ? "src/app/(tabs)/index.tsx"
        : path.startsWith("/section/")
          ? "src/app/section/[group].tsx"
          : ["/ranks", "/chat", "/menu"].includes(path)
            ? `src/app/(tabs)${path}.tsx`
            : `src/app${path}.tsx`;
    expect([g.id, existsSync(join(root, file))]).toEqual([g.id, true]);
  }
});

it("answers the ward names question and offers Open Data layers at Ward boundaries", () => {
  const q = "Is there a way to hide the ward names or colors?";
  const answer = answerQuestion(q, null).text;
  expect(answer).toMatch(/Data layers/);
  expect(answer).toMatch(/Ward names/);
  expect(answer).not.toMatch(/no way|doesn.t exist|not possible/i);
  expect(pageLinks(q)[0]).toEqual({
    label: "Open Data layers",
    path: "/search?panel=layers&focus=wards",
  });
});

it("answers other app questions from the guide, with a button there", () => {
  expect(guideMatches("How do I change the sort order?")[0].id).toBe("sort");
  expect(guideMatches("Where do I turn on dark mode?")[0].id).toBe("settings");
  expect(guideMatches("How do I compare two roads?")[0].id).toBe("compare");
  expect(guideMatches("Where can I delete my chats?")[0].id).toBe("chats");
  // Data questions aren't app questions.
  expect(guideMatches("What is the V/C of Lindsey St?")).toEqual([]);
  expect(pageLinks("How do I turn off the status labels?")).toEqual([
    { label: "Open Rankings", path: "/ranks" },
  ]);
  // An AI answer that names a place gets its button.
  expect(
    pageLinks("Can I make the wards less bright?", "Open Data layers and lower the Opacity."),
  ).toEqual([{ label: "Open Data layers", path: "/search?panel=layers" }]);
  // Unknown features: not sure, never "doesn't exist".
  expect(answerQuestion("Can I fly a drone over Norman?", null).text).toMatch(
    /don’t know that one|not sure/,
  );
});

it("sends the guide and the never-say-it-doesn't-exist rule to the AI", () => {
  const context = buildChatContext({
    inputs: { segments: [], wards: [], counts: [], collisions: [] } as never,
    results: null,
    dataset: "Dataset: test.",
  });
  expect(context).toContain("APP GUIDE");
  for (const rule of appRules) expect(context).toContain(rule);
  // The Excel tool's Data Report and File Format Guide (December 3, 2026).
  expect(context).toMatch(/- Data Report: What the last Update Rankings used and left out/);
  expect(context).toMatch(/- File Format Guide: How new count files and the police crash file should look/);
  expect(read("proxy/src/index.js")).toMatch(/Never say a feature doesn't exist/);
});

it("answers feedback and admin questions from the guide (no control characters in patterns)", () => {
  // eslint-disable-next-line no-control-regex
  expect(readFileSync("src/config/appGuide.ts", "utf8")).not.toMatch(/[\x00-\x08]/);
  expect(guideMatches("How do I edit my report?")[0]?.id).toBe("feedback");
  expect(guideMatches("Where is the inbox?", true).map((g) => g.id)).toContain(
    "admin",
  );
});
