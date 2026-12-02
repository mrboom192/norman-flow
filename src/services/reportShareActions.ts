// The admin Inbox's "pass it along" actions: Email (the admin's own mail app,
// never sent by the app), Share (the system share sheet on phones) or Copy as
// text, Download PDF and Export CSV. Every action first asks the database
// whether this account is a City admin (is_admin()); photo links are signed
// links that expire in 7 days, which the storage rules only give to admins.
// No City staff emails, keys or passwords are written anywhere.
import { Linking, Platform } from "react-native";
import {
  emailLink,
  photoLinkSeconds,
  reportsCsv,
  reportsText,
  shareFileName,
  shareSubject,
  type ShareReport,
} from "../analysis/reportShare";
import { getSupabase } from "./cloud/client";
import { download, pdfType } from "./download";
import { bucket } from "./feedback";
import { requireOnline } from "./network";
import { buildReportsPdf, jpegInfo, type PdfPhoto } from "./reportPdf";

export const notAdmin = "Only City admins can share reports.";
export const csvType = { mimeType: "text/csv", UTI: "public.comma-separated-values-text" };

/** Asks the database whether the signed-in account is an admin. */
export async function requireAdminServer() {
  requireOnline();
  const client = getSupabase();
  if (!client) throw new Error(notAdmin);
  const { data, error } = await client.rpc("is_admin");
  if (error || data !== true) throw new Error(notAdmin);
}

/**
 * Signed links to the photos, valid for 7 days, by path. The storage rules
 * refuse anyone who isn't an admin (no public bucket links, ever).
 */
export async function signedPhotoLinks(paths: string[]) {
  const client = getSupabase();
  if (!client || !paths.length) return {} as Record<string, string>;
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrls(paths, photoLinkSeconds);
  if (error) throw new Error("Couldn’t make the photo links. Please try again.");
  const out: Record<string, string> = {};
  (data ?? []).forEach((d, i) => {
    const path = d.path ?? paths[i];
    if (path && d.signedUrl) out[path] = d.signedUrl;
  });
  return out;
}

/** A photo as a JPEG for the PDF (other formats are redrawn as JPEG in the browser). */
async function photoForPdf(url: string): Promise<PdfPhoto | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const jpeg = jpegInfo(bytes);
    if (jpeg) return jpeg;
    if (Platform.OS !== "web" || typeof createImageBitmap === "undefined") return null;
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return out ? jpegInfo(new Uint8Array(await out.arrayBuffer())) : null;
  } catch {
    return null;
  }
}

/** Photos as files for the share sheet (at most `max` in all). */
export async function photoFiles(reports: ShareReport[], max = 10) {
  const files: File[] = [];
  if (typeof File === "undefined") return files;
  for (const [i, r] of reports.entries())
    for (const [j, url] of r.photoLinks.entries()) {
      if (files.length >= max) return files;
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const blob = await res.blob();
        const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
        files.push(
          new File([blob], `report-${reports.length > 1 ? `${i + 1}-` : ""}photo-${j + 1}.${ext}`, {
            type: blob.type || "image/jpeg",
          }),
        );
      } catch {
        // Left out; its link is still in the text.
      }
    }
  return files;
}

/** Opens the admin's email app with the report filled in; they choose who to send it to. */
export async function emailReports(reports: ShareReport[], contact: boolean) {
  await requireAdminServer();
  const link = emailLink(reports, contact);
  if (Platform.OS === "web") window.location.href = link;
  else await Linking.openURL(link);
}

/** Can this browser open the share sheet (with these files, when given)? */
export function canShare(files: File[] = []) {
  if (Platform.OS !== "web" || typeof navigator === "undefined" || !navigator.share)
    return false;
  if (!files.length) return true;
  try {
    return navigator.canShare?.({ files }) ?? false;
  } catch {
    return false;
  }
}

/**
 * The system share sheet with the text and (when the browser takes files)
 * the photos. Must run straight from the tap: the files are prepared
 * beforehand. Returns "cancelled" when the admin closed the sheet.
 */
export async function shareReports(reports: ShareReport[], contact: boolean, files: File[]) {
  const data: ShareData = {
    title: shareSubject(reports),
    text: reportsText(reports, contact),
  };
  if (files.length && canShare(files)) data.files = files;
  try {
    await navigator.share(data);
    return "shared" as const;
  } catch (e) {
    if ((e as Error).name === "AbortError") return "cancelled" as const;
    throw new Error("Couldn’t open the share sheet. Use Copy as text instead.");
  }
}

/** Copies the reports as plain text. */
export async function copyReports(reports: ShareReport[], contact: boolean) {
  await requireAdminServer();
  const text = reportsText(reports, contact);
  if (Platform.OS === "web" && navigator.clipboard) await navigator.clipboard.writeText(text);
  else throw new Error("Copying isn’t available here.");
}

/** Downloads one PDF page per report, photos embedded. */
export async function downloadReportsPdf(reports: ShareReport[], contact: boolean) {
  await requireAdminServer();
  const photos = await Promise.all(
    reports.map(async (r) =>
      (await Promise.all(r.photoLinks.slice(0, 3).map(photoForPdf))).filter(
        (p): p is PdfPhoto => !!p,
      ),
    ),
  );
  const bytes = buildReportsPdf(reports, photos, { contact });
  await download(bytes, shareFileName(reports, "pdf"), pdfType);
}

/** Downloads the reports as a CSV file. */
export async function exportReportsCsv(reports: ShareReport[], contact: boolean) {
  await requireAdminServer();
  const bytes = new TextEncoder().encode(reportsCsv(reports, contact));
  await download(bytes, shareFileName(reports, "csv"), csvType);
}
