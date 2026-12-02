// One tap sends, even with the keyboard open: send/submit buttons keep the
// text box focused while pressed, act once (no double sends), then close the
// keyboard so the result is visible.
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Keyboard } from "react-native";
import { Button } from "../src/components/ui";

jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));

it("acts on the first tap, ignores a quick second tap, then closes the keyboard", async () => {
  const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => {});
  const onPress = jest.fn(() => new Promise<void>(() => {}));
  await render(<Button label="Send to the City" onPress={onPress} />);
  const button = screen.getByRole("button", { name: "Send to the City" });
  await fireEvent.press(button);
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalled();
  dismiss.mockRestore();
});

it("ignores taps while an earlier press is still saving", async () => {
  let finish = () => {};
  const onPress = jest.fn(
    () => new Promise<void>((resolve) => (finish = resolve)),
  );
  await render(<Button label="Sign in" onPress={onPress} />);
  const button = screen.getByRole("button", { name: "Sign in" });
  await fireEvent.press(button);
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
  finish();
  await Promise.resolve();
  await Promise.resolve();
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(2);
});

it("keeps the text box focused on web while a button is pressed", () => {
  jest.isolateModules(() => {
    jest.doMock("react-native", () => ({
      Platform: { OS: "web" },
      Keyboard: { dismiss: () => {} },
    }));
    const { keepInputFocus } = require("../src/services/keyboard");
    const preventDefault = jest.fn();
    keepInputFocus.onMouseDown({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
  });
});

it("the chat's Send button and Return key send once, then close the keyboard", () => {
  const chat = readFileSync(join(__dirname, "../src/app/(tabs)/chat.tsx"), "utf8");
  expect(chat).toMatch(/testID="chat-send"[\s\S]{0,200}\{\.\.\.keepInputFocus\}/);
  expect(chat).toContain("sending.current = true");
  expect(chat).toMatch(/setDraft\(""\);\s*dismissKeyboard\(\);/);
  expect(chat).toMatch(/onSubmitEditing=\{\(\) => send\(draft\)\}/);
  expect(chat).toMatch(/disabled=\{!draft\.trim\(\) \|\| thinking\}/);
  // The messages scroll view lets taps through to buttons.
  expect(chat).toContain('keyboardShouldPersistTaps="handled"');
});
