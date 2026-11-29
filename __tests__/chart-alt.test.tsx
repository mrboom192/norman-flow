// Every chart has a text alternative: a summary line and View as table.
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ReasonBars } from "../src/components/ReasonBars";
import { TrendChart } from "../src/components/TrendChart";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

it("summarizes a trend chart and shows it as a table on request", async () => {
  await render(
    <TrendChart
      accessibilityLabel="V/C by count year"
      valueName="V/C"
      points={[
        { label: "FY19", value: null },
        { label: "FY23", value: 1.06 },
        { label: "FY25", value: 1.03 },
      ]}
      format={(v) => v.toFixed(2)}
      references={[
        { value: 0.8, label: "Watch line 0.80", dashed: true },
        { value: 1, label: "Over capacity 1.0" },
      ]}
    />,
  );
  expect(
    screen.getByText(
      "V/C by count year: FY23 1.06, FY25 1.03; no data for FY19. Lines: Watch line 0.80, Over capacity 1.0.",
    ),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", {
      name: "View V/C by count year chart as a table",
    }),
  );
  expect(screen.getByText("no data")).toBeTruthy();
  expect(screen.getByLabelText("Year: FY23, V/C: 1.06")).toBeTruthy();
  expect(
    screen.getByRole("button", {
      name: "View V/C by count year chart as a chart",
    }),
  ).toBeTruthy();
});

it("summarizes crash reasons and lists them as a table", async () => {
  await render(
    <ReasonBars
      rows={[
        { label: "Inattention Other", count: 96, share: 0.22 },
        { label: "Human Element", count: 37, share: 0.084 },
      ]}
    />,
  );
  expect(
    screen.getByText(
      "Most recorded reasons: Inattention Other 96 (22%), Human Element 37 (8.4%).",
    ),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "View reasons chart as a table" }),
  );
  expect(
    screen.getByLabelText("Reason: Inattention Other, Crashes: 96, Share: 22%"),
  ).toBeTruthy();
});
