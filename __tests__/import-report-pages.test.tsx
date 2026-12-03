// Import report pages: admins only, the list and the full report (from an
// import saved on this device when the server isn't there), the import
// preview's report, What changed's "See full report", and the tours' sample.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { reportSummary } from "../src/analysis/importReport";
import { sampleImportReport } from "../src/config/sampleImportReport";
import { useImportReports } from "../src/services/importReports";
import { useFlow } from "../src/store/useFlow";
import Page from "../src/app/import-report";
import List from "../src/app/import-reports";
import { ImportReportView } from "../src/components/ImportReportView";
import { WhatChangedSheet } from "../src/components/WhatChanged";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), replace: () => {}, back: () => {}, canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (f: () => void) => {
    const { useEffect } = jest.requireActual<typeof import("react")>("react");
    useEffect(f, [f]);
  },
}));
jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock("../src/services/cloud/client", () => ({ getSupabase: () => null }));
jest.mock("../src/components/Sheet", () => ({
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }),
);

const admin = { id: "a", email: "", username: "admin", role: "admin" } as never;
const local = { ...sampleImportReport, id: "local-1", fileName: "Collisions FY27.xlsx" };

beforeEach(() => {
  mockPush.mockClear();
  mockParams = {};
  useImportReports.setState({ drafts: {}, unsaved: [local], cache: {}, saveError: "" });
  useFlow.setState({ cloudUser: admin });
});

it("non-admins get the admins-only note, and nothing loads", async () => {
  useFlow.setState({ cloudUser: null });
  await render(<List />);
  expect(screen.getByText(/Admins only/)).toBeTruthy();
  expect(screen.queryByText("Collisions FY27.xlsx")).toBeNull();
});

it("lists imports newest first and opens the full report", async () => {
  await render(<List />);
  expect(await screen.findByText("Collisions FY27.xlsx")).toBeTruthy();
  // Without the server it's kept on this device for this visit.
  expect(screen.getByText(/on this device only/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("import-report-local-1"));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/import-report", params: { id: "local-1" } });
});

it("the full report: summary, each reason with row numbers, downloads", async () => {
  mockParams = { id: "local-1" };
  await render(<Page />);
  expect(await screen.findByTestId("report-summary")).toHaveTextContent(
    `${reportSummary(local).used} of ${local.totalRows} rows used · ${reportSummary(local).skipped} not used`,
  );
  expect(screen.getByTestId("report-group-duplicate-row")).toHaveTextContent(/^Row 4 · #SAMPLE-0001/);
  expect(screen.getByText(/Row 2 kept/)).toBeTruthy();
  expect(screen.getByTestId("report-group-outside-row")).toHaveTextContent(/^Row 6/);
  expect(screen.getByText("Download Excel")).toBeTruthy();
  expect(screen.getByText("Download CSV")).toBeTruthy();
  expect(screen.queryByTestId("report-sample")).toBeNull();
});

it("a preview's report opens before Confirm", async () => {
  useImportReports.setState({ drafts: { "x.xlsx": { ...local, id: "preview:x.xlsx", status: "preview" } } });
  mockParams = { id: "preview:x.xlsx" };
  await render(<Page />);
  expect(await screen.findByTestId("report-meta")).toHaveTextContent(/not imported yet/);
});

it("What changed has See full report for the last import (admins)", async () => {
  useFlow.setState({
    changeOpen: true,
    lastChange: { at: "2027-07-01T12:00:00Z", label: "Imported Collisions FY27.xlsx", topTen: [], crossings: [], newlyRanked: [] },
    lastImportReports: [{ id: "local-1", fileName: "Collisions FY27.xlsx" }],
  });
  await render(<WhatChangedSheet />);
  await fireEvent.press(screen.getByText("See full report"));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/import-report", params: { id: "local-1" } });
});

it("the tours' sample report is labeled Sample, with the downloads off", async () => {
  await render(<ImportReportView report={sampleImportReport} sample />);
  expect(screen.getByTestId("report-sample")).toHaveTextContent("Sample");
  for (const label of ["Download Excel", "Download CSV"])
    expect(screen.getByRole("button", { name: label })).toBeDisabled();
});
