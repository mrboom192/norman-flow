// The tours' sample import report: made-up crash rows (no real accident
// numbers or people), built with the real report code so it looks exactly
// like one. Read-only; nothing is loaded or saved.
import {
  crashReportBody,
  type CrashOutcome,
  type ImportReport,
} from "../analysis/importReport";
import type { CrashRow } from "../analysis/rawMatch";

const row = (n: number, accident: string, street: string, cross: string, extra: Partial<CrashRow> = {}): CrashRow => ({
  row: n,
  accident,
  year: "2027",
  datetime: "2027-03-01 08:15",
  fromAt: "At",
  direction: "",
  street,
  crossStreet: cross,
  lat: 35.2,
  lon: -97.44,
  ...extra,
});

const rows: CrashRow[] = [
  row(2, "SAMPLE-0001", "SAMPLE AVE", "FIRST ST"),
  row(3, "SAMPLE-0002", "SAMPLE AVE", "SECOND ST", { fromAt: "From", distance: 300, direction: "DirectionNorth" }),
  row(4, "SAMPLE-0001", "SAMPLE AVE", "FIRST ST"),
  row(5, "SAMPLE-0003", "PRIVATE PROPERTY", "SAMPLE AVE"),
  row(6, "SAMPLE-0004", "EXAMPLE RD", "TEST ST", { lat: 36.1, lon: -95.9 }),
  row(8, "SAMPLE-0005", "PLACEHOLDER ST", "", { lat: undefined, lon: undefined }),
  row(9, "SAMPLE-0006", "QUIET LN", "SAMPLE AVE"),
];
const outcomes: Record<number, CrashOutcome> = {
  2: { use: true, segments: ["SAMPLE AVE | 01"] },
  3: { use: true, segments: ["SAMPLE AVE | 02"] },
  4: { use: false, reason: "duplicate", detail: "Row 2 kept" },
  5: { use: false, reason: "privateProperty" },
  6: { use: false, reason: "outside" },
  8: { use: false, reason: "location" },
  9: { use: false, reason: "notOnSegment" },
};
const labels: Record<string, string> = {
  "SAMPLE AVE | 01": "Sample Ave · First St → Second St",
  "SAMPLE AVE | 02": "Sample Ave · Second St → Third St",
};

export const sampleImportReport: ImportReport = {
  ...crashReportBody(rows, (r) => outcomes[r.row], (id) => labels[id] ?? id, { sheet: "Base_Data" }),
  id: "sample",
  fileName: "Sample crashes FY27.xlsx",
  importedAt: "2027-07-01T15:00:00Z",
  importedBy: "sample_admin",
  status: "imported",
};
