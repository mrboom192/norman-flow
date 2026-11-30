// Vision options (Menu → Appearance): text size, font, bold text, the preview
// line, Reset appearance and the 16px text field floor.
import { expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { StyleSheet } from "react-native";
import { Input, T } from "../src/components/ui";
import { useFlow } from "../src/store/useFlow";
import { fonts } from "../src/theme";
import {
  defaultVision,
  fontChoices,
  inputFontSize,
  letterSpacingFor,
  lineHeightFor,
  savedFontChoice,
  minInputFontSize,
  nearestTextSize,
  resolveFontFamily,
  textSizes,
  type Vision,
  VisionContext,
  visionFamilies,
} from "../src/theme/vision";
import {
  visionDefaults,
  visionIsDefault,
  VisionPreview,
} from "../src/components/VisionOptions";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock("../src/theme/visionFonts", () => ({
  loadVisionFont: async () => {},
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

const root = join(__dirname, "..");

it("offers four text sizes at about 90%, 100%, 120% and 140%", () => {
  expect(textSizes.map((s) => [s.label, s.scale])).toEqual([
    ["Small", 0.9],
    ["Default", 1],
    ["Large", 1.2],
    ["Extra large", 1.4],
  ]);
  expect(fontChoices.map((f) => f.label)).toEqual([
    "Default",
    "Easy-read",
  ]);
});

it("follows the device text size by picking the nearest preset", () => {
  expect(nearestTextSize(1)).toBe("default");
  expect(nearestTextSize(0.82)).toBe("small");
  expect(nearestTextSize(1.15)).toBe("large");
  expect(nearestTextSize(1.35)).toBe("xlarge");
  expect(nearestTextSize(3.1)).toBe("xlarge");
  expect(nearestTextSize(NaN)).toBe("default");
  expect(nearestTextSize(0)).toBe("default");
});

it("keeps text fields at 16px or more at every size", () => {
  for (const s of textSizes)
    expect(inputFontSize(s.scale)).toBeGreaterThanOrEqual(minInputFontSize);
  expect(minInputFontSize).toBe(16);
  expect(inputFontSize(1.4)).toBe(22);
});

it("maps every app font to the chosen font, and Bold makes body text heavier", () => {
  // Default font, no bold: unchanged.
  for (const f of Object.values(fonts))
    expect(resolveFontFamily(f, "default", false)).toBe(f);
  // Bold: regular and medium → semibold, semibold → bold; headings stay.
  expect(resolveFontFamily(fonts.body, "default", true)).toBe(fonts.bold);
  expect(resolveFontFamily(fonts.medium, "default", true)).toBe(fonts.bold);
  expect(resolveFontFamily(fonts.bold, "default", true)).toBe(fonts.extraBold);
  expect(resolveFontFamily(fonts.heading, "default", true)).toBe(fonts.heading);
  // Easy-read replaces body, headings and numbers.
  expect(resolveFontFamily(fonts.body, "easyRead", false)).toBe(
    visionFamilies.easyRead[400],
  );
  expect(resolveFontFamily(fonts.heading, "easyRead", false)).toBe(
    visionFamilies.easyRead[700],
  );
  expect(resolveFontFamily(fonts.number, "easyRead", false)).toBe(
    visionFamilies.easyRead[700],
  );
  expect(resolveFontFamily(fonts.body, "easyRead", true)).toBe(
    visionFamilies.easyRead[600],
  );
  // Fonts the vision options don't know about are left alone.
  expect(resolveFontFamily("Menlo", "easyRead", true)).toBe("Menlo");
});

it("gives Easy-read slightly wider letter and line spacing, and replaces Dyslexia-friendly", () => {
  expect(lineHeightFor("default", 20, undefined)).toBeUndefined();
  expect(lineHeightFor("default", 20, 24)).toBe(24);
  expect(lineHeightFor("easyRead", 20, undefined)).toBe(29);
  expect(lineHeightFor("easyRead", 20, 34)).toBe(34);
  expect(letterSpacingFor("default", 20, undefined)).toBeUndefined();
  expect(letterSpacingFor("easyRead", 20, undefined)).toBe(0.4);
  // Installs that picked Dyslexia-friendly move to Easy-read.
  expect(savedFontChoice("dyslexic")).toBe("easyRead");
  expect(savedFontChoice("easyRead")).toBe("easyRead");
  expect(savedFontChoice("comic")).toBe("default");
});

it("bundles the fonts with the app instead of loading them from a website", () => {
  const loader = readFileSync(join(root, "src/theme/visionFonts.ts"), "utf8");
  expect(loader).not.toMatch(/https?:\/\//);
  // OpenDyslexic was removed (too faint at the top of letters).
  expect(loader).not.toMatch(/OpenDyslexic/);
  for (const weight of ["400Regular", "500Medium", "600SemiBold", "700Bold"])
    expect(loader).toContain(`atkinson-hyperlegible-next/${weight}`);
  // No font is fetched from a font website anywhere in the app.
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? walk(join(dir, e.name))
        : /\.(tsx?|css)$/.test(e.name)
          ? [join(dir, e.name)]
          : [],
    );
  for (const file of walk(join(root, "src")))
    expect(readFileSync(file, "utf8")).not.toMatch(
      /fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/.*font/,
    );
});

const withVision = (vision: Vision, node: React.ReactNode) => (
  <VisionContext value={vision}>{node}</VisionContext>
);
const styleOf = (text: string) =>
  StyleSheet.flatten(screen.getByText(text).props.style);

it("scales all text, including line heights, and swaps the font", async () => {
  await render(
    withVision(
      { scale: 1.4, font: "easyRead", bold: true },
      <>
        <T size={10} style={{ lineHeight: 20 }}>
          Body
        </T>
        <T heading size={30}>
          Heading
        </T>
      </>,
    ),
  );
  expect(styleOf("Body")).toMatchObject({
    fontSize: 14,
    lineHeight: 28,
    fontFamily: visionFamilies.easyRead[600],
  });
  expect(styleOf("Heading")).toMatchObject({
    fontSize: 42,
    fontFamily: visionFamilies.easyRead[700],
  });
  // The app applies the device text size itself, so the OS doesn't again.
  expect(screen.getByText("Body").props.allowFontScaling).toBe(false);
});

it("never shrinks a text field below 16px, even at Small", async () => {
  for (const s of textSizes) {
    await render(
      withVision(
        { ...defaultVision, scale: s.scale },
        <Input placeholder="Search roads" />,
      ),
    );
    const input = screen.getByPlaceholderText("Search roads");
    expect(
      StyleSheet.flatten(input.props.style).fontSize,
    ).toBeGreaterThanOrEqual(16);
  }
});

it("shows the live preview line in the current options", async () => {
  await render(
    withVision(
      { scale: 1.2, font: "easyRead", bold: false },
      <VisionPreview />,
    ),
  );
  expect(screen.getByText("Lindsey St · V/C 1.06")).toBeTruthy();
  expect(styleOf("Lindsey St · V/C 1.06").fontFamily).toBe(
    visionFamilies.easyRead[600],
  );
  expect(
    screen.getByLabelText(/Large text, Easy-read font/),
  ).toBeTruthy();
});

it("saves the choices on the device and Reset appearance puts them back", async () => {
  const fresh = useFlow.getState();
  expect(fresh.textSize).toBeNull(); // follows the device until picked
  expect(fresh.font).toBe("default");
  expect(fresh.boldText).toBe(false);
  useFlow.getState().set({
    textSize: "xlarge",
    font: "easyRead",
    boldText: true,
  });
  const saved = useFlow.persist
    .getOptions()
    .partialize?.(useFlow.getState()) as Record<string, unknown>;
  expect(saved).toMatchObject({
    textSize: "xlarge",
    font: "easyRead",
    boldText: true,
  });
  // Damaged saved values fall back to the defaults.
  const merged = useFlow.persist
    .getOptions()
    .merge?.(
      { textSize: "huge", font: "comic", boldText: "yes" },
      useFlow.getState(),
    ) as ReturnType<typeof useFlow.getState>;
  expect([merged.textSize, merged.font, merged.boldText]).toEqual([
    null,
    "default",
    false,
  ]);
  expect(visionIsDefault(useFlow.getState())).toBe(false);
  useFlow.getState().set({ ...visionDefaults });
  expect(visionIsDefault(useFlow.getState())).toBe(true);
});
