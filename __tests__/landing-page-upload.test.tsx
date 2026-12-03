// /landing "Upload data": files are recognized by their contents, previewed,
// then applied; the lists re-rank with arrows; Undo and Reset still work;
// files that aren't ours are refused with the honest message.
import { beforeAll, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as XLSX from "xlsx";
import { citySegments, rankAll } from "../src/analysis/landing";
import { crashLayer, rankingsName, segmentLayer, wardLayer } from "../src/analysis/prepared";
import Landing from "../src/app/landing";
import type { DatasetFile } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock("expo-router", () => ({ useFocusEffect: () => {}, router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("../src/services/download", () => ({ download: jest.fn() }));
const mockPick = jest.fn<() => Promise<{ name: string; bytes: Uint8Array }[]>>();
jest.mock("../src/services/files", () => ({
  ...(jest.requireActual("../src/services/files") as object),
  pickFiles: () => mockPick(),
}));
let mockBase: DatasetFile[] = [];
jest.mock("../src/services/landingBase", () => ({ loadLandingBase: async () => mockBase }));

const root = join(__dirname, "..");
const { parseFile } = jest.requireActual("../src/services/files") as typeof import("../src/services/files");
beforeAll(async () => {
  mockBase = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({ name, bytes: new Uint8Array(readFileSync(join(root, "assets/data/base", name))) })),
      source: "base" as const,
    })),
  );
});
(globalThis as { window?: unknown }).window ??= globalThis;

const xlsx = (rows: unknown[][], sheet = "Sheet1") => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), sheet);
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
};
async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <Landing />
    </SafeAreaProvider>,
  );
  await act(async () => new Promise((r) => setTimeout(r, 10)));
}
const press = (el: Parameters<typeof fireEvent.press>[0]) =>
  act(async () => {
    fireEvent.press(el);
  });
const upload = async (name: string, bytes: Uint8Array) => {
  mockPick.mockResolvedValueOnce([{ name, bytes }]);
  await press(screen.getByText("Upload data"));
  await act(async () => new Promise((r) => setTimeout(r, 20)));
};
const city = rankAll(citySegments);
const chautauqua = city[7].vc.find((r) => r.road === "CHAUTAUQUA AVE")!;

it("refuses files that aren't ours and changes nothing", async () => {
  await open();
  expect(screen.getByText(/^Files stay on your device\./)).toBeTruthy();
  await upload("class schedule.xlsx", xlsx([["Course", "Room", "Time"], ["MIS 3213", "Price 1040", "9:30"]]));
  expect(screen.getByTestId("landing-upload-error")).toHaveTextContent(
    /^This file isn’t a Norman Flow file, so nothing was changed\./,
  );
  expect(screen.queryByTestId("landing-upload-preview")).toBeNull();
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
});

it("previews and applies the edit template, then Undo and Reset", async () => {
  await open();
  await press(screen.getByLabelText("Ward 7"));
  const csv = [
    "Ward,Road,From,To,Daily volume,Capacity,Collisions",
    `7,Chautauqua Ave,${chautauqua.from},${chautauqua.to},40000,,`,
  ].join("\r\n");
  await upload("my edits.csv", new TextEncoder().encode(csv));
  expect(screen.getByTestId("landing-upload-preview")).toBeTruthy();
  expect(screen.getByTestId("landing-upload-change")).toHaveTextContent(/will change rank in/);
  // Nothing changes before Apply.
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
  await press(screen.getByText("Apply"));
  expect(screen.getByTestId("landing-edits-banner")).toBeTruthy();
  expect(screen.getByTestId(`move-vc-${chautauqua.id}`)).toHaveTextContent("↑4");
  expect(screen.getByTestId(`changed-volume-${chautauqua.id}`)).toBeTruthy();
  await press(screen.getAllByText("Undo")[0]);
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
});

it("asks about an older count year and keeps it as history unless chosen", async () => {
  await open();
  // The red Revert button is always beside Upload data: off, with a note, until something changes.
  const revert = () => within(screen.getByTestId("landing-upload")).getByRole("button", { name: "Revert to original data" });
  expect(revert().props.accessibilityState?.disabled).toBe(true);
  expect(screen.getByTestId("landing-original-note")).toHaveTextContent("You’re viewing the original data");
  const fy26 = XLSX.readFile(join(root, "assets/data/downloads/ACOG FY26.xlsx"));
  const rows = XLSX.utils.sheet_to_json<unknown[]>(fy26.Sheets[fy26.SheetNames[0]], { header: 1, defval: "" });
  // Every count 50% higher, but from 2013.
  const bumped = rows.map((r, i) =>
    i ? r.map((v) => (typeof v === "string" ? v.replace(/(\d{1,3}(?:,\d{3})+|\d{3,})(\s*vpd)/gi, (_, n: string, u: string) => `${Math.round(Number(n.replace(/,/g, "")) * 1.5).toLocaleString("en-US")}${u}`) : v)) : r,
  );
  await upload("old counts.xlsx", xlsx(bumped, "FY 2013"));
  expect(screen.getByText("FY2013 is older than the years already loaded.")).toBeTruthy();
  expect(screen.getByTestId("landing-upload-change")).toHaveTextContent("No ranks will change");
  await press(screen.getByText("Use in rankings"));
  expect(screen.getByText("This may raise ranks based on 2013 traffic.")).toBeTruthy();
  expect(screen.getByTestId("landing-upload-change")).toHaveTextContent(/will change rank in/);
  await press(screen.getByText("Apply"));
  expect(screen.getByTestId("landing-edits-banner")).toBeTruthy();
  expect(screen.getByTestId("landing-message")).toHaveTextContent(/^Applied old counts\.xlsx\./);
  expect(revert().props.accessibilityState?.disabled).toBe(false);
  expect(screen.queryByTestId("landing-original-note")).toBeNull();
  // Revert: the same "Reset to City data?" confirm (Cancel / Reset).
  await press(revert());
  expect(screen.getByText("Reset to City data?")).toBeTruthy();
  await press(screen.getByText("Cancel"));
  expect(screen.getByTestId("landing-edits-banner")).toBeTruthy();
  await press(revert());
  await press(screen.getByText("Reset"));
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
  expect(screen.getByTestId("landing-message")).toHaveTextContent("Back to the City’s data.");
  expect(revert().props.accessibilityState?.disabled).toBe(true);
  // The banner's button has the same name.
  expect(readFileSync(join(root, "src/app/landing.tsx"), "utf8")).not.toMatch(/"Reset to City data"/);
});
