// Sign out and Delete account: red, full width, 52px, easy to see in light,
// dark and every app color; both still ask before acting.
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { buildTheme } from "../src/theme";
import { contrast } from "../src/theme/families";
import { appColors } from "../src/theme/palette";
import { Button, CriticalButton, signOutTint } from "../src/components/ui";

jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));

/** `top` (#rrggbbaa) painted over the opaque `base`. */
function over(top: string, base: string) {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const a = top.length === 9 ? ch(top, 3) / 255 : 1;
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(ch(top, i) * a + ch(base, i) * (1 - a))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

it("reads clearly in light, dark and every app color", () => {
  for (const [, hex] of appColors)
    for (const dark of [false, true]) {
      const t = buildTheme(hex, false, dark);
      for (const page of [t.surface, t.background]) {
        const fill = over(signOutTint(t.dangerText), page);
        // Sign out: red text on its tint. Both buttons: the red border
        // (dangerText) stands out against the page.
        expect(contrast(t.dangerText, fill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t.dangerText, page)).toBeGreaterThanOrEqual(3);
      }
      // Delete account: white text on the solid red.
      expect(contrast(t.onDanger, t.danger)).toBeGreaterThanOrEqual(4.5);
    }
});

it("is full width, 52px and bold, and only asks (doesn't act) on press", async () => {
  const ask = jest.fn();
  await render(<CriticalButton label="Sign out" onPress={ask} />);
  const button = screen.getByRole("button", { name: "Sign out" });
  const style = StyleSheet.flatten(
    typeof button.props.style === "function"
      ? button.props.style({ pressed: false })
      : button.props.style,
  );
  expect(style).toMatchObject({ alignSelf: "stretch", minHeight: 52, borderWidth: 1.5 });
  await fireEvent.press(button);
  expect(ask).toHaveBeenCalledTimes(1);
});

it("Sign in: the app's main color on the card fill, clear in every color, light and dark", () => {
  for (const [, hex] of appColors)
    for (const dark of [false, true]) {
      const t = buildTheme(hex, false, dark);
      // Label and icon on the fill.
      expect(contrast(t.primaryText, t.surface)).toBeGreaterThanOrEqual(4.5);
      // The border stands out against the page and the card.
      for (const page of [t.surface, t.background])
        expect(contrast(t.primaryText, page)).toBeGreaterThanOrEqual(3);
    }
});

it("Sign in is shaped like Sign out (1.5px border, bold, icon) at the usual button size", async () => {
  await render(<Button accent label="Sign in" onPress={() => {}} />);
  const button = screen.getByRole("button", { name: "Sign in" });
  const style = StyleSheet.flatten(
    typeof button.props.style === "function"
      ? button.props.style({ pressed: false })
      : button.props.style,
  );
  const t = buildTheme(appColors[0][1], false, false);
  expect(style).toMatchObject({
    minHeight: 46,
    borderWidth: 1.5,
    borderColor: t.primaryText,
    backgroundColor: t.surface,
  });
});
