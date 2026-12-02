// Passing a feedback report along (City admins only): the plain text used by
// Email, Share and Copy as text, the mailto: link, and the CSV export. Pure
// TypeScript, so it runs in tests. The sender's name and email are left out
// unless the admin ticks "Include sender's contact info". Photo links are
// signed links that expire; this file only writes them into the text.
import { booleanPointInPolygon, point, polygon } from "@turf/turf";
import { googleMapsUrl, segmentMidpoint } from "./mapsLink";
import type { Coordinate, Ward } from "./types";

/** How long the photo links in an email, share or PDF work. */
export const photoLinkDays = 7;
export const photoLinkSeconds = photoLinkDays * 24 * 60 * 60;
export const photoLinkNote = `Photo links expire in ${photoLinkDays} days.`;
export const contactLabel = "Include sender’s contact info";
export const contactNote = "Only share contact info with City staff who need it.";

/** What the share helpers need from a report (a feedback row). */
export type ShareSource = {
  id: string;
  created_at: string;
  name: string | null;
  email: string | null;
  category: string;
  subject: string | null;
  message: string;
  segment_key: string | null;
  lat: number | null;
  lng: number | null;
  status: string;
  photo_paths: string[];
};

/** A report ready to pass along. */
export type ShareReport = {
  id: string;
  date: string;
  category: string;
  status: string;
  subject: string;
  message: string;
  /** "Lindsey St · Berry Rd → Jenkins Ave", or "35.20712, -97.44521", or "". */
  location: string;
  lat: number | null;
  lng: number | null;
  /** The pinned road, if any ("Lindsey St · Berry Rd → Jenkins Ave"). */
  road: string;
  wards: number[];
  mapsUrl: string;
  photoCount: number;
  photoLinks: string[];
  name: string | null;
  email: string | null;
};

const statusLabels: Record<string, string> = {
  new: "Unread",
  read: "Read",
  archived: "Archived",
};
export const statusLabel = (s: string) => statusLabels[s] ?? s;

/** "Mon, Dec 1, 2026, 3:05 PM". */
export const reportDate = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** The ward (or wards) a point lies in, from the loaded ward boundaries. */
export function wardsAt(lat: number, lng: number, wards: Ward[]) {
  const p = point([lng, lat]);
  return wards
    .filter((w) =>
      w.rings.some((ring) => {
        if (ring.length < 3) return false;
        const xy = ring.map(([la, lo]) => [lo, la]);
        const [a, b] = [xy[0], xy[xy.length - 1]];
        if (a[0] !== b[0] || a[1] !== b[1]) xy.push(a);
        return booleanPointInPolygon(p, polygon([xy]));
      }),
    )
    .map((w) => w.id)
    .sort((a, b) => a - b);
}

/**
 * A feedback row with the road's name, wards and a Google Maps link. `road`
 * is the pinned segment (if it's in the loaded data); `photoLinks` are the
 * signed links (they may be missing while loading or for a failed link).
 */
export function toShareReport(
  f: ShareSource,
  opts: {
    categoryLabel: (id: string) => string;
    road?: { label: string; wards: number[]; geometry: Coordinate[] };
    wards?: Ward[];
    photoLinks?: string[];
  },
): ShareReport {
  const pin: Coordinate | undefined =
    f.lat != null && f.lng != null ? [f.lat, f.lng] : undefined;
  const mid = opts.road ? segmentMidpoint(opts.road.geometry) : undefined;
  const at = pin ?? mid;
  const wards = opts.road?.wards.length
    ? [...opts.road.wards].sort((a, b) => a - b)
    : pin && opts.wards
      ? wardsAt(pin[0], pin[1], opts.wards)
      : [];
  const road = opts.road?.label ?? (f.segment_key ? f.segment_key : "");
  const coords = pin ? `${pin[0].toFixed(5)}, ${pin[1].toFixed(5)}` : "";
  return {
    id: f.id,
    date: f.created_at,
    category: opts.categoryLabel(f.category),
    status: statusLabel(f.status),
    subject: f.subject?.trim() || opts.categoryLabel(f.category),
    message: f.message,
    location: road && coords ? `${road} (${coords})` : road || coords,
    lat: f.lat,
    lng: f.lng,
    road,
    wards,
    mapsUrl: at ? googleMapsUrl(at) : "",
    photoCount: f.photo_paths.length,
    photoLinks: opts.photoLinks ?? [],
    name: f.name,
    email: f.email,
  };
}

/** "Ward 3", "Wards 3 and 5", or "". */
export const wardText = (wards: number[]) =>
  !wards.length
    ? ""
    : wards.length === 1
      ? `Ward ${wards[0]}`
      : `Wards ${wards.slice(0, -1).join(", ")} and ${wards.at(-1)}`;

/** The place in a subject line: the road, else the coordinates, else "No location". */
const placeOf = (r: ShareReport) =>
  r.road ? r.road.split(" · ")[0] : r.location || "No location";

/** "Norman Flow report: Road damage / pothole – Lindsey St". */
export function shareSubject(reports: ShareReport[]) {
  if (reports.length === 1)
    return `Norman Flow report: ${reports[0].category} – ${placeOf(reports[0])}`;
  return `Norman Flow reports: ${reports.length} reports`;
}

/** One report as plain text (Email, Share, Copy as text). */
export function reportText(r: ShareReport, contact: boolean) {
  const lines = [
    r.subject,
    `Category: ${r.category}`,
    `Sent: ${reportDate(r.date)}`,
    `Location: ${r.location || "No location given"}`,
  ];
  if (r.wards.length) lines.push(wardText(r.wards));
  if (r.mapsUrl) lines.push(`Google Maps: ${r.mapsUrl}`);
  if (contact) {
    lines.push(`From: ${r.name || "No name given"}`);
    lines.push(`Email: ${r.email || "No email given"}`);
  }
  lines.push("", "Message:", r.message.trim());
  if (r.photoCount) {
    lines.push("", `Photos (${r.photoCount}):`);
    if (r.photoLinks.length) r.photoLinks.forEach((u, i) => lines.push(`${i + 1}. ${u}`));
    else lines.push("Links not available. Open the report in Norman Flow.");
  }
  return lines.join("\n");
}

/** Every report's text, with the photo link note once at the end. */
export function reportsText(reports: ShareReport[], contact: boolean) {
  const body = reports
    .map((r, i) =>
      reports.length > 1 ? `Report ${i + 1} of ${reports.length}\n${reportText(r, contact)}` : reportText(r, contact),
    )
    .join("\n\n----------\n\n");
  const photos = reports.some((r) => r.photoLinks.length);
  return `${body}${photos ? `\n\n${photoLinkNote}` : ""}\n\nSent from Norman Flow (City admin inbox).`;
}

/** Long emails can fail to open in some mail apps: shortened past this. */
export const emailMaxChars = 8000;
export const emailShortened =
  "(Shortened to fit an email. Download the PDF for the full reports.)";

/**
 * A mailto: link with the subject and body filled in and no recipient: the
 * admin picks who to send it to. The app never sends email itself.
 */
export function emailLink(reports: ShareReport[], contact: boolean) {
  let body = reportsText(reports, contact);
  if (body.length > emailMaxChars)
    body = `${body.slice(0, emailMaxChars - emailShortened.length - 2).trimEnd()}\n\n${emailShortened}`;
  // %20 for spaces and %0D%0A for line breaks, which every mail app reads.
  const enc = (s: string) =>
    encodeURIComponent(s.replace(/\r?\n/g, "\r\n"));
  return `mailto:?subject=${enc(shareSubject(reports))}&body=${enc(body)}`;
}

export const csvColumns = [
  "Date",
  "Category",
  "Status",
  "Message",
  "Location",
  "Latitude",
  "Longitude",
  "Road / segment",
  "Ward",
  "Photo count",
] as const;

const csvCell = (v: string | number | null | undefined) => {
  const s = v == null ? "" : String(v);
  // Cells starting with = + - @ would run as formulas in Excel: prefix a quote.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** "2026-12-01 09:05" (local time), a date Excel reads as a date. */
export function csvDate(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** The CSV export: one row per report; Name and Email only when asked. */
export function reportsCsv(reports: ShareReport[], contact: boolean) {
  const head = [...csvColumns, ...(contact ? ["Sender name", "Sender email"] : [])];
  const rows = reports.map((r) => [
    csvDate(r.date),
    r.category,
    r.status,
    r.message.trim(),
    r.location,
    r.lat ?? "",
    r.lng ?? "",
    r.road,
    r.wards.join("; "),
    r.photoCount,
    ...(contact ? [r.name ?? "", r.email ?? ""] : []),
  ]);
  // A byte order mark so Excel reads the text as UTF-8.
  return `﻿${[head, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** "Norman-Flow-reports-2026-12-02.csv" (one report: its date in the name). */
export function shareFileName(reports: ShareReport[], ext: "csv" | "pdf", today = new Date()) {
  const day = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return reports.length === 1
    ? `Norman-Flow-report-${day(new Date(reports[0].date))}.${ext}`
    : `Norman-Flow-reports-${day(today)}.${ext}`;
}
