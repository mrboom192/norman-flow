// The navy strip behind the phone's status bar, and the HTML status bar setup.
import { expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBarBackdrop } from "../src/components/StatusBarBackdrop";
import { useFlow } from "../src/store/useFlow";
import { appColorSet } from "../src/theme";
import { linggo } from "../src/theme/palette";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {} },
}));

const metrics = (top: number) => ({
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top, left: 0, right: 0, bottom: 34 },
});

it("fills the top safe area with the header color, in light and dark mode", async () => {
  for (const dark of [false, true]) {
    useFlow.setState({ dark, primary: linggo.navy });
    await render(
      <SafeAreaProvider initialMetrics={metrics(47)}>
        <StatusBarBackdrop />
      </SafeAreaProvider>,
    );
    const style = screen.getByTestId("status-bar-backdrop").props.style;
    expect(style.height).toBe(47);
    expect(style.backgroundColor).toBe(linggo.navy);
  }
});

it("draws nothing where there is no inset (desktop, Safari's toolbar)", async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics(0)}>
      <StatusBarBackdrop />
    </SafeAreaProvider>,
  );
  expect(screen.queryByTestId("status-bar-backdrop")).toBeNull();
});

it("uses a translucent status bar with the #263577 theme color", () => {
  const html = readFileSync(join(__dirname, "../src/app/+html.tsx"), "utf8");
  expect(html).toMatch(/name="theme-color" content="#263577"/);
  expect(html).toMatch(
    /apple-mobile-web-app-status-bar-style"\s+content="black-translucent"/,
  );
  expect(html).toMatch(/viewport-fit=cover/);
  expect(appColorSet(linggo.navy).statusBar).toBe("#263577");
});
