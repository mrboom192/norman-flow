// Fixes from the final pre-presentation check (December 4, 2026).
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

it("the desktop Menu header's Add new data button is for admins only", () => {
  const s = src("src/components/MenuScreen.tsx");
  const i = s.indexOf('label="Add new data & re-rank"\n                  onPress={() => router.push("/import")}');
  expect(i).toBeGreaterThan(0);
  expect(s.slice(i - 200, i)).toContain("{admin && (");
});

it("a tour sample page left in the history doesn't pull the app to the Menu when the tour ends", () => {
  const s = src("src/app/tour-admin.tsx");
  expect(s).toContain('usePathname() === "/tour-admin"');
  expect(s).toContain("if (allowed || !showing) return;");
});

it("tour scrolling measures a sheet's item where it will rest, not mid slide-in", () => {
  const s = src("src/components/tourPlacement.ts");
  expect(s).toContain("box.top - slideOffset(el)");
});

it("an official road change only sends a lane count for one-way streets (the table refuses others)", () => {
  const s = src("src/services/officialRoadChanges.ts");
  expect(s).toContain("p_lanes: change.type === oneWayKey ? (change.lanes ?? null) : null");
});
