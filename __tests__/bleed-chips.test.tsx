// Horizontal chip rows run to the screen edges on phones: the first chip
// lines up with the page content and the last can scroll fully into view.
import { expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StyleSheet } from "react-native";
import { ChipRow } from "../src/components/ChipRow";
import { ScreenInset } from "../src/components/ui";

jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));

it("reaches past the page padding and pads its content by the same amount", async () => {
  await render(
    <ScreenInset.Provider value={16}>
      <ChipRow
        label="Filter"
        options={["All", "Unread", "Road damage / pothole", "Traffic or signals"].map(
          (label) => ({ key: label, label, active: label === "All", onPress: () => {} }),
        )}
      />
    </ScreenInset.Provider>,
  );
  const scroll = screen.getByTestId("bleed-scroll");
  expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ marginHorizontal: -16 });
  expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
    paddingHorizontal: 16,
  });
});

it("every horizontal chip row uses it", () => {
  for (const file of [
    "src/app/inbox/index.tsx",
    "src/app/about/glossary.tsx",
    "src/components/ChatQuestions.tsx",
  ]) {
    const text = readFileSync(join(__dirname, "..", file), "utf8");
    expect(text).toMatch(/ChipRow|BleedScroll/);
  }
  for (const file of ["src/app/about/glossary.tsx", "src/components/ChatQuestions.tsx"]) {
    const text = readFileSync(join(__dirname, "..", file), "utf8");
    expect(text).not.toMatch(/<ScrollView\s+horizontal/);
  }
});
