// The tour card's buttons read clearly: Next/Done is the solid main button,
// Back and Pause are white with a thin border, Finish tour is plain text, and
// the "Step X of N" pill is dark with white text. 4.5:1 text in every app
// color, light and dark.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "@jest/globals";
import { buildTheme } from "../src/theme";
import { contrast } from "../src/theme/families";
import { appColors } from "../src/theme/palette";

const tour = readFileSync(join(__dirname, "../src/components/CoachTour.tsx"), "utf8");

it("Next/Done is solid; Back and Pause secondary; Finish tour plain; the pill dark", () => {
  expect(tour).toMatch(/<Button\s+solid\s+label=\{last \? "Done" : "Next"\}/);
  expect(tour).toMatch(/const secondary = \{ backgroundColor: c\.surface, borderColor: c\.muted \};/);
  expect(tour).toMatch(/<Button outline label="Pause" onPress=\{onPause\} style=\{secondary\} \/>/);
  expect(tour).toMatch(/label="Back"\s+onPress=\{\(\) => go\(step - 1\)\}\s+style=\{secondary\}/);
  expect(tour).toMatch(/label="Finish tour"[\s\S]{0,120}borderWidth: 0, backgroundColor: "transparent"/);
  expect(tour).toMatch(/backgroundColor: c\.solidButton,[\s\S]{0,120}testID="tour-step-pill"/);
  expect(tour).toMatch(/Step \{step \+ 1\} of \{steps\.length\}/);
  expect(tour).toMatch(/color: c\.onSolidButton \}\}\s*>\s*Step/);
});

it("every button and the pill pass 4.5:1 in every app color, light and dark", () => {
  for (const [name, color] of appColors as unknown as [string, string][]) {
    for (const dark of [false, true]) {
      const c = buildTheme(color, false, dark);
      const id = `${name} ${dark ? "dark" : "light"}`;
      // Next/Done and the Step pill.
      expect([id, contrast(c.onSolidButton, c.solidButton) >= 4.5]).toEqual([id, true]);
      // Back, Pause and Finish tour: the outline text on the card.
      const text = c.outlineText ?? c.ink;
      expect([id, contrast(text, c.surface) >= 4.5]).toEqual([id, true]);
      // The secondary buttons' thin border shows on the card.
      expect([id, contrast(c.muted, c.surface) >= 3]).toEqual([id, true]);
      // The main button stands out from the card.
      expect([id, contrast(c.solidButton, c.surface) >= 3]).toEqual([id, true]);
    }
  }
});
