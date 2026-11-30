// Desktop web: a full-height, square-cornered sidebar, and every white box
// (FullSection, the map card, the chat panel, the ranked list, the map) with
// the same 20px corners. Phones keep full-width sections.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("draws the sidebar as a square, full-height panel", () => {
  const nav = read("src/components/DesktopNav.tsx");
  expect(nav).not.toMatch(/borderTopRightRadius|borderBottomRightRadius/);
  expect(nav).toMatch(/height: "100%"/);
});

it("rounds every desktop white box with the same radius", () => {
  const ui = read("src/components/ui.tsx");
  expect(ui).toMatch(/export const boxRadius = 20;/);
  // FullSection: rounded with a border and shadow on desktop, full width on phones.
  const section = ui.slice(ui.indexOf("export function FullSection"));
  expect(section).toMatch(/desktop\s*\?[\s\S]*?borderRadius: boxRadius/);
  expect(section).toMatch(/marginHorizontal: -inset/);
  for (const file of [
    "src/components/MapPreviewCard.tsx",
    "src/app/(tabs)/chat.tsx",
    "src/app/(tabs)/ranks.tsx",
    "src/app/search.tsx",
  ])
    expect([
      file,
      /borderRadius: boxRadius|Radius: boxRadius/.test(read(file)),
    ]).toEqual([file, true]);
});
