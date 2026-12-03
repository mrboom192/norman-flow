// Section D component tests: reset dialogs, the official preset's Save,
// accent-colored buttons and the dataset banner.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { officialPresetId } from "../src/analysis/capacity";
import { emptyInputs, type Results } from "../src/analysis/types";
import { CapacityPresets } from "../src/components/CapacityPresets";
import { DatasetBanner } from "../src/components/DatasetBanner";
import {
  ResetAliasesButton,
  beforeRestoreName,
  useRestoreOriginal,
} from "../src/components/ResetActions";
import { Button } from "../src/components/ui";
import { buildTheme } from "../src/theme";
import { dialogs } from "../src/config/dialogs";
import {
  type DatasetFile,
  differsFromOriginal,
  useFlow,
} from "../src/store/useFlow";
import { appColors, defaultPrimary } from "../src/theme/palette";

const mockSaveToCloud = jest.fn(async (_name: string) => {});
jest.mock("../src/services/cloud/session", () => ({
  saveToCloud: (name: string) => mockSaveToCloud(name),
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
// lucide ships ESM only; icons don't matter here.
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);
// Bundled assets (PDF, GeoJSON) aren't loadable in Jest.
jest.mock("../src/services/bundledFiles", () => ({
  acogPdf: { name: "acog.pdf", label: "ACOG PDF", module: 1, mimeType: "" },
  openBundledFile: jest.fn(async () => {}),
  bundledDataFile: () => undefined,
}));

const results = (official = true): Results => ({
  official,
  runAt: "2026-11-17T00:00:00.000Z",
  segments: [],
  wards: {},
  unmatched: [],
  diagnostics: {
    countsMatched: 0,
    countsUnmatched: 0,
    collisionsMatched: 0,
    collisionsUnmatched: 0,
    laneChecks: 0,
  },
  settings: useFlow.getState().settings,
  sources: [],
});
const upload: DatasetFile = {
  source: "uploaded",
  name: "added.csv",
  type: "CSV",
  summary: "",
  data: emptyInputs(),
  visible: true,
};

beforeEach(() => {
  useFlow.setState({
    files: [],
    results: results(),
    previous: null,
    aliases: {},
    capacityPresets: [],
  });
});

function RestoreHarness({ onDone }: { onDone?: (name?: string) => void }) {
  const restore = useRestoreOriginal(onDone);
  return (
    <>
      <Button label="Restore original rankings" onPress={restore.ask} />
      {restore.dialog}
    </>
  );
}

it("Restore offers to save first; Cancel changes nothing; Restore without saving restores", async () => {
  const restoreOfficial = jest.fn();
  useFlow.setState({ restoreOfficial, files: [upload], savedVersions: [] });
  await render(<RestoreHarness />);
  await fireEvent.press(screen.getByText("Restore original rankings"));
  expect(dialogs.restoreOriginal).toMatchObject({
    title: "Save your current rankings first?",
    body: "Restoring goes back to the official FY26 rankings. Imported files will be removed. Saved versions are kept.",
    save: "Save and restore",
    confirm: "Restore without saving",
  });
  expect(screen.getByText(dialogs.restoreOriginal.title)).toBeTruthy();
  expect(screen.getByText(dialogs.restoreOriginal.body)).toBeTruthy();
  // Restore without saving is the red button; the others aren't.
  const fill = (name: string) =>
    StyleSheet.flatten(screen.getByRole("button", { name }).props.style)
      .backgroundColor;
  const red = buildTheme(defaultPrimary, false, false).danger;
  expect(fill("Restore without saving")).toBe(red);
  expect(fill("Save and restore")).not.toBe(red);
  expect(fill("Cancel")).not.toBe(red);

  await fireEvent.press(screen.getByText("Cancel"));
  expect(screen.queryByText(dialogs.restoreOriginal.title)).toBeNull();
  expect(restoreOfficial).not.toHaveBeenCalled();
  expect(useFlow.getState().files).toEqual([upload]);

  await fireEvent.press(screen.getByText("Restore original rankings"));
  await fireEvent.press(screen.getByText("Restore without saving"));
  expect(restoreOfficial).toHaveBeenCalledTimes(1);
  expect(useFlow.getState().savedVersions).toEqual([]);
});

it("Save and restore names the copy, saves it to Saved versions, then restores", async () => {
  const order: string[] = [];
  const restoreOfficial = jest.fn(() => order.push("restore"));
  useFlow.setState({ restoreOfficial, files: [upload], savedVersions: [] });
  const onDone = jest.fn();
  await render(<RestoreHarness onDone={onDone} />);
  await fireEvent.press(screen.getByText("Restore original rankings"));
  await fireEvent.press(screen.getByText("Save and restore"));
  // The name step, prefilled like "Before restore – Nov 29".
  const field = screen.getByLabelText("Version name");
  expect(field.props.value).toBe(beforeRestoreName());
  expect(beforeRestoreName(new Date(2026, 10, 29))).toBe(
    "Before restore – Nov 29",
  );
  await fireEvent.changeText(field, "Before restore – test");
  useFlow.subscribe((s, prev) => {
    if (s.savedVersions.length > prev.savedVersions.length) order.push("save");
  });
  await fireEvent.press(
    screen.getByRole("button", { name: "Save and restore" }),
  );
  const saved = useFlow.getState().savedVersions;
  expect(saved.map((v) => v.name)).toEqual(["Before restore – test"]);
  // The copy keeps the imported file, so loading it brings them back.
  expect(saved[0].uploads.map((f) => f.name)).toEqual([upload.name]);
  expect(order).toEqual(["save", "restore"]);
  expect(onDone).toHaveBeenCalledWith("Before restore – test");
});

it("Save and restore saves to the account when signed in", async () => {
  const restoreOfficial = jest.fn();
  useFlow.setState({
    restoreOfficial,
    files: [upload],
    savedVersions: [],
    cloudUser: { id: "u1", email: "a@example.test", username: "a_user" },
  });
  try {
    await render(<RestoreHarness />);
    await fireEvent.press(screen.getByText("Restore original rankings"));
    await fireEvent.press(screen.getByText("Save and restore"));
    await fireEvent.press(
      screen.getByRole("button", { name: "Save and restore" }),
    );
    expect(mockSaveToCloud).toHaveBeenCalledWith(beforeRestoreName());
    expect(useFlow.getState().savedVersions).toEqual([]); // not a device copy
    expect(restoreOfficial).toHaveBeenCalledTimes(1);
  } finally {
    useFlow.setState({ cloudUser: null });
  }
});

it("says you're already on the original rankings when nothing changed", async () => {
  const restoreOfficial = jest.fn();
  useFlow.setState({
    restoreOfficial,
    files: [{ ...upload, source: "base" }],
  });
  await render(<RestoreHarness />);
  await fireEvent.press(screen.getByText("Restore original rankings"));
  expect(
    screen.getByText("You’re already on the official FY26 rankings."),
  ).toBeTruthy();
  expect(screen.queryByText(dialogs.restoreOriginal.title)).toBeNull();
  await fireEvent.press(screen.getByText("OK"));
  expect(restoreOfficial).not.toHaveBeenCalled();
});

it("counts imported files and lane or capacity changes as different from the original", () => {
  const base = { ...upload, source: "base" as const };
  const settings = useFlow.getState().settings;
  expect(differsFromOriginal({ files: [base], settings })).toBe(false);
  expect(differsFromOriginal({ files: [base, upload], settings })).toBe(true);
  expect(
    differsFromOriginal({
      files: [base],
      settings: { ...settings, laneOverrides: { "MAIN ST#1": 4 } },
    }),
  ).toBe(true);
  // The match distance isn't used by the official rankings.
  expect(
    differsFromOriginal({
      files: [base],
      settings: { ...settings, matchDistance: 99 },
    }),
  ).toBe(false);
});

it("Restore original rankings is a red outline button with red text", async () => {
  await render(
    <Button
      outline
      danger
      label="Restore original rankings"
      onPress={() => {}}
    />,
  );
  const t = buildTheme(defaultPrimary, false, false);
  const button = screen.getByRole("button", {
    name: "Restore original rankings",
  });
  const style = StyleSheet.flatten(button.props.style);
  expect(style.borderColor).toBe(t.dangerText);
  expect(style.backgroundColor).toBe("transparent");
  expect(
    StyleSheet.flatten(
      screen.getByText("Restore original rankings").props.style,
    ).color,
  ).toBe(t.dangerText);
});

it("D2: Reset column aliases asks first; Cancel keeps them; Reset clears them", async () => {
  useFlow.setState({ aliases: { road: ["Street Name"] } });
  await render(<ResetAliasesButton />);
  await fireEvent.press(screen.getByText("Reset custom column aliases"));
  expect(screen.getByText(dialogs.resetAliases.title)).toBeTruthy();
  await fireEvent.press(screen.getByText("Cancel"));
  expect(useFlow.getState().aliases).toEqual({ road: ["Street Name"] });

  await fireEvent.press(screen.getByText("Reset custom column aliases"));
  await fireEvent.press(screen.getByText("Reset"));
  expect(useFlow.getState().aliases).toEqual({});
});

it("D2/D4: capacity editor: official Save is disabled; Reset asks first and restores ACOG values", async () => {
  await render(<CapacityPresets mode="edit" onMode={() => {}} />);
  expect(
    screen.getByText(
      "The default ACOG preset can’t be changed. Use Save as new.",
    ),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Save" }).props.accessibilityState,
  ).toMatchObject({ disabled: true });

  const field = screen.getByLabelText("2-lane arterial LOS E capacity");
  await fireEvent.changeText(field, "25000");
  await fireEvent.press(screen.getByText("Reset LOS E capacities"));
  expect(screen.getByText(dialogs.resetCapacities.title)).toBeTruthy();
  expect(screen.getByText("Save first")).toBeTruthy();

  await fireEvent.press(screen.getByText("Cancel"));
  expect(
    screen.getByLabelText("2-lane arterial LOS E capacity").props.value,
  ).toBe("25000");

  await fireEvent.press(screen.getByText("Reset LOS E capacities"));
  await fireEvent.press(screen.getByText("Reset"));
  expect(
    screen.getByLabelText("2-lane arterial LOS E capacity").props.value,
  ).toBe("17100");
  expect(useFlow.getState().capacityPresets).toEqual([]);
});

it("D5: themed buttons follow the selected accent color immediately", async () => {
  await render(
    <>
      <Button label="Add or replace files" onPress={() => {}} />
      <Button label="Replay tutorial" onPress={() => {}} />
    </>,
  );
  for (const [, color] of appColors) {
    useFlow.setState({ primary: color });
    await screen.rerender(
      <>
        <Button label="Add or replace files" onPress={() => {}} />
        <Button label="Replay tutorial" onPress={() => {}} />
      </>,
    );
    for (const label of ["Add or replace files", "Replay tutorial"])
      expect(
        StyleSheet.flatten(
          screen.getByRole("button", { name: label }).props.style,
        ).backgroundColor,
        // White fills buttons with charcoal so they show on white cards.
      ).toBe(buildTheme(color, false, false).primary);
  }
});

it("D7: the banner says official by default, and offers a way back after an import", async () => {
  await render(<DatasetBanner />);
  expect(
    screen.getByText("Current rankings · Traffic counts FY19, FY21, FY23, FY25, FY26 · Crashes 2016–Aug 2026"),
  ).toBeTruthy();
  expect(screen.queryByText("Use base data only")).toBeNull();

  const restoreOfficial = jest.fn();
  useFlow.setState({
    restoreOfficial,
    files: [
      {
        ...upload,
        name: "norman_flow_rankings 2027.csv",
        importedAt: "2026-11-17T12:00:00.000Z",
        data: { ...emptyInputs(), summaries: [] },
      },
    ],
  });
  await screen.rerender(<DatasetBanner />);
  expect(
    screen.getByText(
      /^Viewing base data plus your uploaded data: norman_flow_rankings 2027\.csv, added .+\.$/,
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByText("Use base data only"));
  expect(restoreOfficial).not.toHaveBeenCalled(); // asks first
  await fireEvent.press(screen.getByText("Restore without saving"));
  expect(restoreOfficial).toHaveBeenCalled();
});

it("the what-if banner offers Back to our rankings", async () => {
  const applyPreset = jest.fn();
  useFlow.setState({
    applyPreset,
    settings: {
      ...useFlow.getState().settings,
      capacityPreset: {
        id: "p",
        name: "Test",
        values: {},
        createdAt: "",
        updatedAt: "",
      },
    },
  });
  await render(<DatasetBanner />);
  expect(
    screen.getByText(
      "What-if view: capacities from “Test”. Our baseline rankings are available separately.",
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByText("Back to our rankings"));
  expect(applyPreset).toHaveBeenCalledWith(officialPresetId);
});
