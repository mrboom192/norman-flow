// /landing: the 24 ranked lists (8 wards × V/C, collisions, combined) match
// "Norman Ward Rankings (24 Lists).xlsx" exactly at the start (every ward and
// segment row, every rank and value), re-rank with the app's own rules after
// an edit, and can be reverted. Edits last only while the page is open.
import { expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import {
  applyOverrides,
  checkValue,
  citySegments,
  listKinds,
  listsCsv,
  listsWorkbook,
  rankAll,
  rankField,
  rankMoves,
  readTemplate,
  segmentText,
  templateCsv,
  topRows,
  wardNumbers,
  wardSheetRows,
} from "../src/analysis/landing";
import { displayRoad } from "../src/analysis/roads";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const book = XLSX.read(
  readFileSync(join(__dirname, "fixtures/Norman Ward Rankings (24 Lists).xlsx")),
);
/** The workbook's rows: ward → list → "rank|road|segment|values". */
function workbookLists() {
  const out: Record<number, Record<string, string[]>> = {};
  for (const ward of wardNumbers) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[`Ward ${ward}`], {
      header: 1,
      defval: "",
      raw: true,
    });
    const lists: Record<string, string[]> = {};
    let kind = "";
    for (const r of rows) {
      const first = String(r[0]);
      if (/^1\. Traffic/.test(first)) kind = "vc";
      else if (/^2\. Collisions/.test(first)) kind = "collisions";
      else if (/^3\. Combined/.test(first)) kind = "combined";
      else if (kind && typeof r[0] === "number")
        (lists[kind] ??= []).push(
          kind === "vc"
            ? `${r[0]}|${r[1]}|${r[2]}|${Number(r[3]).toFixed(12)}|${r[4]}|${r[5]}|${r[6]}`
            : kind === "collisions"
              ? `${r[0]}|${r[1]}|${r[2]}|${r[3]}|${r[4]}`
              : `${r[0]}|${r[1]}|${r[2]}|${r[3]}|${r[4]}|${r[5]}`,
        );
    }
    out[ward] = lists;
  }
  return out;
}

const city = rankAll(citySegments);

it("starts with exactly the workbook's 24 lists: every row, rank and value", () => {
  const sheet = workbookLists();
  let rows = 0;
  for (const ward of wardNumbers)
    for (const kind of listKinds) {
      const app = city[ward][kind].map((r) => {
        const base = `${r[rankField[kind]]}|${displayRoad(r.road)}|${segmentText(r)}`;
        return kind === "vc"
          ? `${base}|${r.vc!.toFixed(12)}|${r.maxVolume}|${r.capacity}|${r.miles}`
          : kind === "collisions"
            ? `${base}|${r.collisions}|${r.miles}`
            : `${base}|${r.vcRank}|${r.collisionRank}|${r.combinedScore}`;
      });
      expect([ward, kind, [...app].sort()]).toEqual([ward, kind, [...sheet[ward][kind]].sort()]);
      rows += app.length;
    }
  // 161 ward-segment rows in each of the three list types.
  expect(rows).toBe(161 * 3);
});

it("puts boundary segments in each ward they touch, with shared ranks that skip", () => {
  const lindsey = citySegments.find((s) => s.road === "LINDSEY ST" && s.from === "BERRY RD")!;
  expect(lindsey.wards).toEqual([4, 7]);
  expect(city[7].vc[0].id).toBe(lindsey.id);
  expect(city[4].vc.some((r) => r.id === lindsey.id)).toBe(true);
  // Ward 1 combined: 1, 1, 3, 3, …
  expect(city[1].combined.slice(0, 4).map((r) => r.combinedRank)).toEqual([1, 1, 3, 3]);
});

it("re-ranks every list after an edit and reports how ranks moved", () => {
  const chautauqua = city[7].vc.find((r) => r.road === "CHAUTAUQUA AVE")!;
  const edited = applyOverrides(citySegments, { [chautauqua.id]: { volume: 40000 } });
  const now = rankAll(edited);
  const row = now[7].vc.find((r) => r.id === chautauqua.id)!;
  expect(row.vc).toBeCloseTo(40000 / 34200, 10);
  expect(row.vcRank).toBe(1);
  const moves = rankMoves(city, now);
  expect(moves[`7|vc|${chautauqua.id}`]).toBe(4);
  expect(moves[`7|vc|${now[7].vc[1].id}`]).toBe(-1);
  // Combined follows: V/C rank + collision rank.
  for (const r of now[7].combined) expect(r.combinedScore).toBe(r.vcRank! + r.collisionRank!);
  // Reverting (no overrides) gives the City's lists back.
  expect(rankAll(applyOverrides(citySegments, {}))).toEqual(city);
});

it("ranks a segment once it gets its first traffic count", () => {
  const uncounted = citySegments.find((s) => s.volume === undefined && s.capacity && s.wards.includes(5))!;
  const now = rankAll(applyOverrides(citySegments, { [uncounted.id]: { volume: 9000 } }));
  expect(now[5].vc.some((r) => r.id === uncounted.id)).toBe(true);
  expect(rankMoves(city, now)[`5|vc|${uncounted.id}`]).toBe("new");
  // No crash count yet: not in the collisions or combined lists.
  expect(now[5].collisions.some((r) => r.id === uncounted.id)).toBe(false);
});

it("checks typed values", () => {
  expect(checkValue("volume", "18,075")).toEqual({ value: 18075 });
  expect(checkValue("volume", "")).toEqual({ error: "Daily volume can’t be blank." });
  expect(checkValue("collisions", "-3")).toEqual({ error: "Collisions can’t be negative." });
  expect(checkValue("capacity", "abc")).toEqual({ error: "LOS E capacity must be a number." });
  expect(checkValue("capacity", "500")).toEqual({ error: "LOS E capacity must be at least 1,000." });
  expect(checkValue("volume", "999999")).toEqual({ error: "Daily volume can’t be more than 300,000." });
  expect(checkValue("collisions", "2.5")).toEqual({ error: "Collisions must be a whole number." });
});

it("reads the CSV template, ignoring blanks and explaining bad rows", () => {
  const template = templateCsv(citySegments);
  expect(template.split("\r\n")[0]).toBe("Ward,Road,From,To,Daily volume,Capacity,Collisions");
  // The untouched template changes nothing.
  expect(readTemplate(template, citySegments).count).toBe(0);
  const csv = [
    "Ward,Road,From,To,Daily volume,Capacity,Collisions",
    "7,Lindsey St,Berry Rd,Jenkins Ave,20000,,500",
    "7,Nowhere Rd,A St,B St,1,,",
    "1,Lindsey St,Berry Rd,Jenkins Ave,1,,",
    "7,Classen Blvd,SH-9,12th Ave NE/SE,,,-4",
  ].join("\n");
  const { changes, errors, count } = readTemplate(csv, citySegments);
  expect(count).toBe(1);
  expect(Object.values(changes)).toEqual([{ volume: 20000, collisions: 500 }]);
  expect(errors).toEqual([
    "Row 3: no segment Nowhere Rd (A St → B St).",
    "Row 4: Lindsey St isn’t in Ward 1.",
    "Row 5: Collisions can’t be negative.",
  ]);
  expect(readTemplate("Ward,Road\n1,x", citySegments).errors[0]).toMatch(/^Missing columns: From, To/);
});

it("downloads one sheet per ward in the workbook's layout, marked when edited", () => {
  const wb = listsWorkbook(XLSX, city, false);
  expect(wb.SheetNames).toEqual(wardNumbers.map((w) => `Ward ${w}`));
  const rows = wardSheetRows(7, city[7], false);
  expect(rows[0]).toEqual(["Ward 7: Ranked Lists"]);
  expect(rows[3]).toEqual(["1. Traffic volume: V/C ratio (highest first)"]);
  expect(wardSheetRows(7, city[7], true)[0][0]).toMatch(/^Edited version/);
  expect(listsCsv(city, true)).toMatch(/^"?Edited version/);
  expect(listsCsv(city, false).split("\r\n").filter(Boolean)).toHaveLength(1 + 161 * 3);
});

// ---- The page ---------------------------------------------------------------
/* eslint-disable import/first */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Landing from "../src/app/landing";
/* eslint-enable import/first */

// The app opens with a push, so the browser's Back returns to /landing.
const mockReplace = jest.fn();
const mockDownload = jest.fn();
jest.mock("expo-router", () => ({
  useFocusEffect: () => {},
  router: { replace: jest.fn(), push: (...a: unknown[]) => mockReplace(...a) },
}));
jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("../src/services/download", () => ({
  download: (...a: unknown[]) => mockDownload(...a),
}));
jest.mock("../src/services/landingBase", () => ({ loadLandingBase: async () => [] }));
// Desktop layout (the table) when a test sets this; phones otherwise.
let mockDesktop = false;
jest.mock("../src/components/desktopLayout", () => ({ useDesktopLayout: () => mockDesktop }));

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  },
});
(globalThis as { window?: unknown }).window ??= globalThis;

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
const lindseyId = citySegments.find((s) => s.road === "LINDSEY ST" && s.from === "BERRY RD")!.id;
const chautauquaId = city[7].vc.find((r) => r.road === "CHAUTAUQUA AVE")!.id;

it("shows a ward's lists, all three stacked, sortable by column, with no citywide list", async () => {
  store.clear();
  await open();
  await press(screen.getByLabelText("Ward 7"));
  expect(screen.getByTestId("landing-ward-title")).toHaveTextContent("Ward 7: Ranked Lists");
  expect(screen.getByTestId("landing-list-vc")).toBeTruthy();
  expect(screen.queryByTestId("landing-list-collisions")).toBeNull();
  expect(screen.getByText("1.057")).toBeTruthy();
  await press(screen.getByLabelText("All 3 lists"));
  for (const k of ["vc", "collisions", "combined"])
    expect(screen.getByTestId(`landing-list-${k}`)).toBeTruthy();
  await press(screen.getByLabelText("Collisions"));
  // First tap: most first; second tap: fewest first.
  await press(screen.getByTestId("sort-collisions-collisions"));
  await press(screen.getByTestId("sort-collisions-collisions"));
  const rows = screen.getAllByTestId(/^row-collisions-/);
  expect(rows[0].props.testID).toBe(`row-collisions-${chautauquaId}`);
  expect(screen.queryByText(/citywide/i)).toBeNull();
  expect(screen.queryByText(/recommend/i)).toBeNull();
});

it("edits a value, re-ranks with arrows, then reverts by cell, Undo and Reset", async () => {
  store.clear();
  await open();
  await press(screen.getByLabelText("Ward 7"));
  await press(screen.getByText("Try your own numbers"));
  const input = screen.getByTestId(`edit-volume-${chautauquaId}`);
  await act(async () => fireEvent.changeText(input, "40000"));
  await act(async () => fireEvent(input, "blur"));
  expect(
    screen.getByText(
      "Your changes aren’t saved. They only last while this page is open and are gone if you refresh or leave. Export to keep a copy.",
    ),
  ).toBeTruthy();
  // The banner has the exports.
  // (Print PDF is web only; jest runs as a phone.)
  for (const label of ["Export Excel", "Export CSV"])
    expect(screen.getAllByText(label).length).toBeGreaterThan(1);
  expect(screen.getByTestId(`move-vc-${chautauquaId}`)).toHaveTextContent("↑4");
  expect(screen.getByTestId(`move-vc-${lindseyId}`)).toHaveTextContent("↓1");
  expect(screen.getByTestId(`changed-volume-${chautauquaId}`)).toBeTruthy();
  // Nothing is stored in the browser (only the dark mode choice).
  expect([...store.keys()].filter((k) => k !== "nf-landing-dark")).toEqual([]);
  // The cell's own reset.
  await press(screen.getByTestId(`reset-volume-${chautauquaId}`));
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
  // Undo brings the edit back; Undo again removes it.
  await press(screen.getByText("Undo"));
  expect(screen.getByTestId("landing-edits-banner")).toBeTruthy();
  // Revert to original data asks first.
  await press(screen.getAllByText("Revert to original data")[0]);
  await press(screen.getByText("Reset"));
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
});

it("warns before leaving with changes, and nothing offers to save", async () => {
  store.clear();
  {
    // (The browser's own refresh warning is checked in a browser: jest runs as a phone.)
    await open();
    await press(screen.getByLabelText("Ward 7"));
    await press(screen.getByText("Try your own numbers"));
    const input = screen.getByTestId(`edit-volume-${chautauquaId}`);
    await act(async () => fireEvent.changeText(input, "40000"));
    await act(async () => fireEvent(input, "blur"));
    // The app link asks first.
    await press(screen.getByTestId("landing-cta-bottom"));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText("Leave? Your changes will be lost. Export first?")).toBeTruthy();
    await press(screen.getByText("Leave"));
    expect(mockReplace).toHaveBeenCalledWith("/");
    mockReplace.mockClear();
  }
  expect(screen.queryByText("Save this version")).toBeNull();
  expect(screen.queryByText(/Saved versions/)).toBeNull();
});

it("shows the top X of every list, ties included, and exports follow it", async () => {
  store.clear();
  await open();
  // A new visit starts from the City's data (nothing was kept).
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
  await press(screen.getByLabelText("Ward 1"));
  await press(screen.getByLabelText("Combined"));
  await press(screen.getByLabelText("Top 3"));
  // Ward 1 combined: two share #1 and two share #3, so Top 3 shows 4 rows.
  const combined = city[1].combined;
  const expected = combined.filter((r) => r.combinedRank! <= combined[2].combinedRank!).length;
  expect(screen.getAllByTestId(/^row-combined-/)).toHaveLength(expected);
  expect(screen.getByTestId("landing-count-combined")).toHaveTextContent(
    new RegExp(`^Showing top 3 of ${combined.length}.*Includes ties\\.$`),
  );
  // The choice applies to the other wards and to all 3 lists at once.
  await press(screen.getByLabelText("Ward 7"));
  await press(screen.getByLabelText("All 3 lists"));
  for (const k of ["vc", "collisions", "combined"])
    expect(screen.getByTestId(`landing-count-${k}`)).toHaveTextContent(/^Showing top 3 of/);
  // A short list shows all its rows.
  await act(async () => fireEvent.changeText(screen.getByTestId("landing-top-custom"), "7"));
  await act(async () => fireEvent(screen.getByTestId("landing-top-custom"), "blur"));
  expect(screen.getByTestId("landing-count-vc")).toHaveTextContent(`Showing all ${city[7].vc.length}`);
  await press(screen.getByLabelText("Ward 1"));
  // A custom number.
  await act(async () => fireEvent.changeText(screen.getByTestId("landing-top-custom"), "7"));
  await act(async () => fireEvent(screen.getByTestId("landing-top-custom"), "blur"));
  expect(screen.getByTestId("landing-count-vc")).toHaveTextContent(/^Showing top 7 of/);
  // Exports follow it, then "Export all rows".
  await press(screen.getByText("Export CSV"));
  let [bytes, name] = mockDownload.mock.calls.at(-1)! as [Uint8Array, string];
  expect(name).toBe("Norman Ward Rankings (24 Lists) - Top 7.csv");
  let csv = new TextDecoder().decode(bytes);
  expect(csv.split("\r\n")[0]).toMatch(/Top 7 in each list\. Includes ties\./);
  const top7 = wardNumbers.reduce(
    (sum, w) => sum + listKinds.reduce((t, k) => t + topRows(city[w][k], k, 7).length, 0),
    0,
  );
  expect(csv.split("\r\n").filter(Boolean)).toHaveLength(2 + top7);
  await press(screen.getByTestId("landing-export-all"));
  await press(screen.getByText("Export CSV"));
  [bytes, name] = mockDownload.mock.calls.at(-1)! as [Uint8Array, string];
  expect(name).toBe("Norman Ward Rankings (24 Lists).csv");
  csv = new TextDecoder().decode(bytes);
  expect(csv.split("\r\n").filter(Boolean)).toHaveLength(1 + 161 * 3);
  // All.
  await press(screen.getByLabelText("All rows"));
  expect(screen.getByTestId("landing-count-vc")).toHaveTextContent(/^Showing all/);
});

it("rejects bad input with a clear message", async () => {
  store.clear();
  await open();
  await press(screen.getByLabelText("Ward 7"));
  await press(screen.getByText("Try your own numbers"));
  const input = screen.getByTestId(`edit-volume-${chautauquaId}`);
  await act(async () => fireEvent.changeText(input, "-5"));
  await act(async () => fireEvent(input, "blur"));
  expect(screen.getByTestId("landing-message")).toHaveTextContent(
    "Chautauqua Ave (SH-9 → Imhoff Rd): Daily volume can’t be negative.",
  );
  expect(screen.queryByTestId("landing-edits-banner")).toBeNull();
});

it("downloads the lists, marked when edited, and links into the app", async () => {
  store.clear();
  await open();
  await press(screen.getByText("Export CSV"));
  expect(mockDownload.mock.calls.at(-1)![1]).toBe("Norman Ward Rankings (24 Lists).csv");
  // Only the bottom "Explore in the Norman Flow app →" is left (December 3, 2026).
  expect(screen.queryByTestId("landing-cta-top")).toBeNull();
  expect(screen.getAllByText("Explore in the Norman Flow app →")).toHaveLength(1);
  expect(screen.getAllByText("See the map, road details and more.")).toHaveLength(1);
  expect(screen.getAllByText("Sign in there to save versions across devices.")).toHaveLength(1);
  await press(screen.getByTestId("landing-cta-bottom"));
  expect(mockReplace).toHaveBeenCalledWith("/");
  expect(screen.getByText(/Files stay on your device\./)).toBeTruthy();
  expect(screen.getByText(/Built by Team LINGGO/)).toBeTruthy();
});

it("desktop: sort chips above each table sort like the column headers, sharing one sort", async () => {
  mockDesktop = true;
  try {
    const order = (kind: string) => screen.getAllByTestId(new RegExp(`^row-${kind}-`)).map((r) => r.props.testID);
    const lists = { vc: "Traffic volume (V/C)", collisions: "Collisions", combined: "Combined" } as const;
    store.clear();
    await open();
    await press(screen.getByLabelText("Ward 7"));
    for (const [kind, label] of Object.entries(lists)) {
      await press(screen.getByLabelText(label));
      // A chip for every column but the segment, alongside the clickable headers.
      expect(screen.getByTestId(`sort-desktop-${kind}-rank`)).toBeTruthy();
      expect(screen.getByTestId(`sort-${kind}-rank`)).toBeTruthy();
      expect(screen.queryByTestId(`sort-desktop-${kind}-segment`)).toBeNull();
      const valueKey = kind === "combined" ? "score" : kind;
      const chip = () => screen.getByTestId(`sort-desktop-${kind}-${valueKey}`);
      const header = () => screen.getByTestId(`sort-${kind}-${valueKey}`);
      // Two taps on the chip, then put it back and two taps on the header.
      await press(chip());
      await press(chip());
      const byChip = order(kind);
      // One shared state: the header shows the same sort and label.
      expect(chip().props.accessibilityLabel).toBe(header().props.accessibilityLabel);
      expect(chip().props.accessibilityLabel).toMatch(/, ascending$/);
      expect(chip()).toHaveTextContent(/↑$/);
      expect(header()).toHaveTextContent(/↑$/);
      await press(screen.getByTestId(`sort-${kind}-rank`));
      expect(screen.getByTestId(`sort-desktop-${kind}-rank`).props.accessibilityLabel).toMatch(/, ascending$/);
      const byRank = order(kind);
      await press(header());
      await press(header());
      expect(order(kind)).toEqual(byChip);
      expect(chip()).toHaveTextContent(/↑$/);
      // And back to rank order from the chip.
      await press(screen.getByTestId(`sort-desktop-${kind}-rank`));
      expect(order(kind)).toEqual(byRank);
    }
    // Collisions, fewest first, as on phones.
    await press(screen.getByLabelText("Collisions"));
    await press(screen.getByTestId("sort-desktop-collisions-collisions"));
    await press(screen.getByTestId("sort-desktop-collisions-collisions"));
    expect(order("collisions")[0]).toBe(`row-collisions-${chautauquaId}`);
  } finally {
    mockDesktop = false;
  }
});
