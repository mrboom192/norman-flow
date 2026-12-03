// Passing a feedback report along from the admin Inbox: the email (mailto:,
// no recipient), the share/copy text, the PDF and the CSV. Contact info is
// left out unless the admin ticks the box; photo links are 7-day signed
// links; non-admins see no buttons and every action asks the database first.
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { Linking } from "react-native";
import {
  contactLabel,
  contactNote,
  csvColumns,
  emailLink,
  photoLinkNote,
  photoLinkSeconds,
  reportsCsv,
  reportsText,
  shareFileName,
  shareSubject,
  type ShareReport,
  toShareReport,
  wardsAt,
} from "../src/analysis/reportShare";
import { tourStepsFor } from "../src/config/tours";
import type { Feedback } from "../src/services/feedback";
import { buildReportsPdf, jpegInfo, wrap } from "../src/services/reportPdf";
import { useFlow } from "../src/store/useFlow";
import { ShareActions } from "../src/components/ReportShare";
import * as actions from "../src/services/reportShareActions";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: (_t, key) => (key === "__esModule" ? false : () => null) }),
);
jest.mock("../src/services/network", () => ({
  requireOnline: () => {},
  openExternal: () => true,
  isOnline: () => true,
}));
const mockDownloads: { name: string; bytes: Uint8Array; type: unknown }[] = [];
jest.mock("../src/services/download", () => ({
  pdfType: { mimeType: "application/pdf", UTI: "com.adobe.pdf" },
  download: async (bytes: Uint8Array, name: string, type: unknown) => {
    mockDownloads.push({ bytes, name, type });
  },
}));

// The fake database: is_admin() answers from `mockServerAdmin`; signing logs
// the expiry asked for.
let mockServerAdmin = true;
const mockCalls: { op: string; args: unknown[] }[] = [];
jest.mock("../src/services/cloud/client", () => ({
  getSupabase: () => ({
    rpc: async (name: string) => {
      mockCalls.push({ op: "rpc", args: [name] });
      return name === "is_admin" ? { data: mockServerAdmin, error: null } : { data: null, error: null };
    },
    storage: {
      from: (bucket: string) => ({
        createSignedUrls: async (paths: string[], expires: number) => {
          mockCalls.push({ op: "sign", args: [bucket, paths, expires] });
          if (!mockServerAdmin) return { data: null, error: { message: "not allowed" } };
          return {
            data: paths.map((p) => ({ path: p, signedUrl: `https://x.supabase.co/storage/v1/object/sign/${bucket}/${p}?token=t` })),
            error: null,
          };
        },
        getPublicUrl: () => {
          throw new Error("public links are never used");
        },
      }),
    },
  }),
}));

const report: Feedback = {
  id: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-12-01T15:05:00Z",
  user_id: null,
  name: "Pat Example",
  email: "pat@example.test",
  category: "road",
  subject: "Pothole on Lindsey",
  message: "Deep pothole by the curb.\nNear the bus stop, \"right lane\".",
  segment_key: null,
  lat: 35.20712,
  lng: -97.44521,
  status: "new",
  photo_paths: ["11111111-1111-4111-8111-111111111111/0.jpg"],
  edited_at: null,
};
const ward3 = {
  id: 3,
  source: "test",
  rings: [[[35.1, -97.5], [35.3, -97.5], [35.3, -97.4], [35.1, -97.4]] as [number, number][]],
};
const build = (f: Feedback, links: string[] = ["https://signed.example/0.jpg?token=t"]) =>
  toShareReport(f, {
    categoryLabel: (id) => (id === "road" ? "Road damage / pothole" : "Other"),
    wards: [ward3],
    photoLinks: links,
  });

beforeEach(() => {
  mockServerAdmin = true;
  mockCalls.length = 0;
  mockDownloads.length = 0;
});

it("builds the email with subject, message, date, location, map link and photo links, and no recipient", () => {
  const r = build(report);
  expect(r.wards).toEqual([3]);
  expect(wardsAt(35.0, -97.45, [ward3])).toEqual([]);
  expect(shareSubject([r])).toBe("Norman Flow report: Road damage / pothole – 35.20712, -97.44521");
  const link = emailLink([r], false);
  expect(link.startsWith("mailto:?subject=")).toBe(true);
  const body = decodeURIComponent(link.split("&body=")[1]);
  expect(body).toContain("Deep pothole by the curb.");
  expect(body).toMatch(/Sent: .*Dec 1, 2026/);
  expect(body).toContain("Location: 35.20712, -97.44521");
  expect(body).toContain("Ward 3");
  expect(body).toContain("https://www.google.com/maps/search/?api=1&query=35.207120,-97.445210");
  expect(body).toContain("1. https://signed.example/0.jpg?token=t");
  expect(body).toContain(photoLinkNote);
  expect(photoLinkNote).toBe("Photo links expire in 7 days.");
  // Contact info only when asked.
  expect(body).not.toContain("Pat Example");
  expect(body).not.toContain("pat@example.test");
  const withContact = decodeURIComponent(emailLink([r], true).split("&body=")[1]);
  expect(withContact).toContain("From: Pat Example");
  expect(withContact).toContain("Email: pat@example.test");
});

it("names the pinned road in the subject and text", () => {
  const r = toShareReport(
    { ...report, segment_key: "LINDSEY ST | 03", lat: null, lng: null },
    {
      categoryLabel: () => "Road damage / pothole",
      road: { label: "Lindsey St · Berry Rd → Jenkins Ave", wards: [7, 1], geometry: [[35.2, -97.45], [35.2, -97.43]] },
    },
  );
  expect(shareSubject([r])).toBe("Norman Flow report: Road damage / pothole – Lindsey St");
  expect(r.wards).toEqual([1, 7]);
  expect(r.mapsUrl).toContain("query=35.200000,-97.440000");
  expect(reportsText([r], false)).toContain("Wards 1 and 7");
});

it("exports a CSV with the requested columns, quoting, and contact only when checked", () => {
  const r = build(report);
  const csv = reportsCsv([r, build({ ...report, id: "2", message: "=HYPERLINK(\"x\")", photo_paths: [] }, [])], false);
  const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
  expect(lines[0]).toBe(csvColumns.join(","));
  expect(lines[0]).toBe("Date,Category,Status,Message,Location,Latitude,Longitude,Road / segment,Ward,Photo count");
  expect(csv).toContain('"Deep pothole by the curb.\r\nNear the bus stop, ""right lane""."'.replace("\r\n", "\n"));
  expect(csv).toContain(",Unread,");
  expect(csv).toMatch(/\r\n2026-12-01 \d\d:05,Road damage/);
  expect(csv).toContain("35.20712,-97.44521,,3,1");
  // A message that looks like a formula can't run in Excel.
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  expect(csv).not.toContain("pat@example.test");
  expect(csv).not.toContain("Pat Example");
  const withContact = reportsCsv([r], true);
  expect(withContact).toContain("Sender name,Sender email");
  expect(withContact).toContain("Pat Example,pat@example.test");
  expect(shareFileName([r], "csv")).toBe("Norman-Flow-report-2026-12-01.csv");
  expect(shareFileName([r, r], "pdf", new Date(2026, 11, 2))).toBe("Norman-Flow-reports-2026-12-02.pdf");
});

/** A tiny "JPEG": the start marker and a frame header (enough to embed). */
const fakeJpeg = (w: number, h: number) =>
  Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);

it("makes one PDF page per report with the photos embedded and a working Maps link", () => {
  expect(jpegInfo(fakeJpeg(40, 30))).toMatchObject({ width: 40, height: 30, components: 3 });
  expect(jpegInfo(Uint8Array.from([0x89, 0x50]))).toBeNull();
  const reports = [build(report), build({ ...report, id: "2", photo_paths: [] }, [])];
  const photo = jpegInfo(fakeJpeg(40, 30))!;
  const pdf = buildReportsPdf(reports, [[photo], []], { contact: false, madeOn: "Dec 2, 2026" });
  const text = Array.from(pdf, (b) => String.fromCharCode(b)).join("");
  expect(text.startsWith("%PDF-1.4")).toBe(true);
  expect(text).toContain("/Type /Pages /Kids");
  expect(text).toMatch(/\/Count 2 >>/);
  expect(text).toContain("/Filter /DCTDecode");
  expect(text).toContain("/Width 40 /Height 30");
  expect(text).toContain("/URI (https://www.google.com/maps/search/?api=1&query=35.207120,-97.445210)");
  expect(text).toContain("(Deep pothole by the curb.) Tj");
  expect(text).toContain("Page 2 of 2");
  expect(text).not.toContain("Pat Example");
  expect(text).not.toContain("pat@example.test");
  // Every cross-reference points at its object.
  const xref = Number(text.match(/startxref\n(\d+)/)![1]);
  const offsets = text.slice(xref).match(/^\d{10} 00000 n $/gm)!.map((l) => Number(l.slice(0, 10)));
  offsets.forEach((o, i) => expect(text.slice(o, o + 12)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
  const withContact = Array.from(buildReportsPdf(reports, [[], []], { contact: true }), (b) => String.fromCharCode(b)).join("");
  expect(withContact).toContain("Pat Example");
  expect(wrap("one two three four", 40, 10).length).toBeGreaterThan(1);
});

it("uses 7-day signed photo links, checks the admin with the database, and downloads the PDF and CSV", async () => {
  const links = await actions.signedPhotoLinks(report.photo_paths);
  expect(photoLinkSeconds).toBe(7 * 24 * 60 * 60);
  expect(mockCalls.find((c) => c.op === "sign")!.args).toEqual(["feedback-photos", report.photo_paths, 604800]);
  expect(Object.values(links)[0]).toContain("/object/sign/feedback-photos/");
  const r = build(report, []);
  await actions.exportReportsCsv([r], false);
  await actions.downloadReportsPdf([r], false);
  expect(mockDownloads.map((d) => d.name)).toEqual(["Norman-Flow-report-2026-12-01.csv", "Norman-Flow-report-2026-12-01.pdf"]);
  expect(mockCalls.filter((c) => c.op === "rpc" && c.args[0] === "is_admin")).toHaveLength(2);
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined as never);
  await actions.emailReports([r], false);
  expect(open.mock.calls[0][0]).toMatch(/^mailto:\?subject=Norman%20Flow%20report/);

  // Not an admin on the server: nothing is downloaded, signed or opened.
  mockServerAdmin = false;
  mockDownloads.length = 0;
  open.mockClear();
  await expect(actions.exportReportsCsv([r], false)).rejects.toThrow(actions.notAdmin);
  await expect(actions.downloadReportsPdf([r], false)).rejects.toThrow(actions.notAdmin);
  await expect(actions.emailReports([r], false)).rejects.toThrow(actions.notAdmin);
  await expect(actions.copyReports([r], false)).rejects.toThrow(actions.notAdmin);
  await expect(actions.signedPhotoLinks(report.photo_paths)).rejects.toThrow();
  expect(mockDownloads).toHaveLength(0);
  expect(open).not.toHaveBeenCalled();
});

it("shows the buttons and the contact checkbox (off) only to admins", async () => {
  useFlow.setState({ cloudUser: { id: "u", email: "u@example.test", username: "u", role: "user" } });
  const view = await render(<ShareActions items={[report]} />);
  expect(screen.queryByTestId("share-actions")).toBeNull();
  expect(screen.queryByText("Email")).toBeNull();
  await view.unmount();
  expect(mockCalls).toHaveLength(0);

  useFlow.setState({ cloudUser: { id: "a", email: "a@example.test", username: "a", role: "admin" } });
  await render(<ShareActions items={[report]} />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  for (const label of ["Email", "Copy as text", "Download PDF", "Export CSV"])
    expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByText(contactLabel)).toBeTruthy();
  expect(screen.getByText(contactNote)).toBeTruthy();
  const box = screen.getByTestId("share-contact");
  expect(box.props.accessibilityState).toEqual({ checked: false });
  await fireEvent.press(box);
  expect(screen.getByTestId("share-contact").props.accessibilityState).toEqual({ checked: true });
  await fireEvent.press(screen.getByText("Export CSV"));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  expect(new TextDecoder().decode(mockDownloads[0].bytes)).toContain("Pat Example,pat@example.test");
});

it("keeps the tour's sample buttons disabled", () => {
  // The presentation tour opens the sample report for everyone; every
  // button on every sample screen is disabled.
  const steps = tourStepsFor("presentation", { signedIn: false, admin: false });
  expect(steps.some((s) => s.title === "Open a report")).toBe(true);
  const demo = readFileSync(join(__dirname, "../src/app/tour-admin.tsx"), "utf8");
  const buttons = [...demo.matchAll(/<Button\b[\s\S]*?\/>/g)].map((m) => m[0]);
  expect(buttons.length).toBeGreaterThan(10);
  for (const b of buttons) expect([b, /\bdisabled\b/.test(b)]).toEqual([b, true]);
  const sample = demo.slice(demo.indexOf("function SampleShare"), demo.indexOf("function InboxDemo"));
  for (const label of ["Email", "Share", "Download PDF", "Export CSV"])
    expect(sample).toMatch(new RegExp(`label="${label}"\\s+disabled`));
  expect(demo).toMatch(/<SampleShare \/>[\s\S]*<SampleShare compact \/>/);
});

it("never puts staff emails, the service role key or public photo links in the app", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f)) files.push(p);
    }
  };
  walk(join(__dirname, "../src"));
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    expect([f, /service_role|SERVICE_ROLE/.test(s)]).toEqual([f, false]);
    expect([f, /getPublicUrl/.test(s)]).toEqual([f, false]);
    expect([f, /@normanok\.gov/i.test(s)]).toEqual([f, false]);
  }
  const share = ["analysis/reportShare.ts", "services/reportShareActions.ts", "services/reportPdf.ts", "components/ReportShare.tsx"]
    .map((f) => readFileSync(join(__dirname, "../src", f), "utf8"))
    .join("\n");
  expect(share).not.toMatch(/password\s*[:=]/i);
  expect(share).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.(gov|com|org|net)\b/);
});

it("labels statuses in plain words", () => {
  const r: ShareReport = build({ ...report, status: "archived" });
  expect(r.status).toBe("Archived");
});
