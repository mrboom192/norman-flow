// "Download PDF" for feedback reports (City admins only): one page per report
// with its subject, date, category, location, a Google Maps link (clickable),
// the message and its photos embedded (JPEG). Builds on the small PDF writer
// in pdf.ts; pure TypeScript, so it runs in tests. Contact info only when
// the admin asked for it.
import {
  reportDate,
  type ShareReport,
  wardText,
} from "../analysis/reportShare";
import { encode, escape, fit, num, textWidth } from "./pdf";

/** A JPEG photo ready to embed. */
export type PdfPhoto = { bytes: Uint8Array; width: number; height: number; components: number };

/** Reads a JPEG's size and color components (null when it isn't a JPEG). */
export function jpegInfo(bytes: Uint8Array): PdfPhoto | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1];
    // Standalone markers have no length.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    // Start of frame (baseline, extended, progressive...), not DHT/JPG/DAC.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      const components = bytes[i + 9];
      if (!width || !height) return null;
      return { bytes, width, height, components };
    }
    i += 2 + len;
  }
  return null;
}

const page = { width: 612, height: 792, margin: 44 };

/** Text the PDF fonts can draw: characters they don't have are dropped. */
const drawable = (s: string) =>
  s.replace(/[^\x20-\x7E\n–\u2014·’‘“”…éÉ→]/gu, "");

/** Splits text into lines that fit the width (long words are cut). */
export function wrap(text: string, width: number, size: number, isBold = false) {
  const out: string[] = [];
  for (const para of drawable(text).split(/\r?\n/)) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    let line = "";
    for (let word of para.split(/\s+/).filter(Boolean)) {
      while (textWidth(word, size, isBold) > width) {
        let cut = word.length - 1;
        while (cut > 1 && textWidth(word.slice(0, cut), size, isBold) > width) cut--;
        if (line) out.push(line);
        out.push(word.slice(0, cut));
        line = "";
        word = word.slice(cut);
      }
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, isBold) <= width) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

type Obj = string | { dict: string; bytes: Uint8Array };

/**
 * One page per report. `photos[i]` are report i's photos (JPEG; others
 * left out). Returns the PDF's bytes.
 */
export function buildReportsPdf(
  reports: ShareReport[],
  photos: PdfPhoto[][],
  opts: { contact: boolean; madeOn?: string },
): Uint8Array {
  const { margin } = page;
  const width = page.width - margin * 2;
  // 1 catalog, 2 pages, 3–4 fonts, 5 info; then per page: page, content,
  // link annotation (when there's a map link), images.
  const objects: Obj[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "", // pages, filled in at the end
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Title (${escape(encode(reports.length === 1 ? "Norman Flow report" : "Norman Flow reports"))}) /Producer (Norman Flow) >>`,
  ];
  const add = (o: Obj) => objects.push(o) && objects.length;
  const pageIds: number[] = [];
  const madeOn = opts.madeOn ?? new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  reports.forEach((r, index) => {
    const ops: string[] = [];
    const text = (s: string, x: number, y: number, size: number, isBold = false, gray = 0) =>
      ops.push(
        `${num(gray)} g BT /${isBold ? "F2" : "F1"} ${size} Tf ${num(x)} ${num(y)} Td (${escape(encode(drawable(s)))}) Tj ET`,
      );
    let y = page.height - margin - 10;
    text("Norman Flow report", margin, y, 10, true, 0.35);
    y -= 26;
    for (const line of wrap(r.subject, width, 18, true).slice(0, 2)) {
      text(line, margin, y, 18, true);
      y -= 22;
    }
    y -= 2;
    const facts: [string, string][] = [
      ["Sent", reportDate(r.date)],
      ["Category", r.category],
      ["Status", r.status],
      ["Location", r.location || "No location given"],
    ];
    if (r.wards.length) facts.push(["Ward", wardText(r.wards).replace(/^Wards? /, "")]);
    if (opts.contact) {
      facts.push(["From", r.name || "No name given"]);
      facts.push(["Email", r.email || "No email given"]);
    }
    for (const [label, value] of facts) {
      text(label, margin, y, 10, true, 0.3);
      const lines = wrap(value, width - 70, 10);
      lines.slice(0, 3).forEach((l, i) => text(l, margin + 70, y - i * 13, 10));
      y -= 13 * Math.max(1, Math.min(3, lines.length)) + 3;
    }
    let link: string | null = null;
    if (r.mapsUrl) {
      text("Map", margin, y, 10, true, 0.3);
      const label = fit("Open in Google Maps", width - 70, 10);
      ops.push(`0.12 0.32 0.7 rg BT /F1 10 Tf ${num(margin + 70)} ${num(y)} Td (${escape(encode(label))}) Tj ET 0 g`);
      const w = textWidth(label, 10);
      link = `<< /Type /Annot /Subtype /Link /Rect [${num(margin + 70)} ${num(y - 3)} ${num(margin + 70 + w)} ${num(y + 11)}] /Border [0 0 0] /A << /S /URI /URI (${escape(r.mapsUrl)}) >> >>`;
      y -= 13;
      text(fit(r.mapsUrl, width - 70, 8), margin + 70, y, 8, false, 0.4);
      y -= 16;
    }
    // Divider, then the message.
    ops.push(`0.85 G 0.6 w ${num(margin)} ${num(y)} m ${num(margin + width)} ${num(y)} l S`);
    y -= 20;
    text("Message", margin, y, 11, true);
    y -= 16;
    const shots = photos[index] ?? [];
    // Room kept for the photos at the bottom.
    const photoRoom = shots.length ? 190 : 0;
    const footer = margin + 18;
    const maxLines = Math.max(1, Math.floor((y - footer - photoRoom - 10) / 14));
    const lines = wrap(r.message.trim(), width, 10.5);
    lines.slice(0, maxLines).forEach((l) => {
      text(l, margin, y, 10.5);
      y -= 14;
    });
    if (lines.length > maxLines) {
      text("(Message continues in the Norman Flow inbox.)", margin, y, 9, false, 0.4);
      y -= 14;
    }
    // Photos side by side, scaled to fit their box.
    const images: string[] = [];
    if (shots.length) {
      y -= 10;
      text(`Photos (${shots.length})`, margin, y, 11, true);
      y -= 10;
      const gap = 10;
      const boxW = (width - gap * 2) / 3;
      const boxH = Math.min(160, y - footer - 6);
      shots.slice(0, 3).forEach((p, i) => {
        const scale = Math.min(boxW / p.width, boxH / p.height);
        const w = p.width * scale;
        const h = p.height * scale;
        const id = add({
          dict: `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /${p.components === 1 ? "DeviceGray" : p.components === 4 ? "DeviceCMYK" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode${p.components === 4 ? " /Decode [1 0 1 0 1 0 1 0]" : ""} /Length ${p.bytes.length} >>`,
          bytes: p.bytes,
        });
        images.push(`/Im${i} ${id} 0 R`);
        ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(margin + i * (boxW + gap))} ${num(y - h)} cm /Im${i} Do Q`);
      });
      if (shots.length < r.photoCount)
        text(`${r.photoCount - shots.length} more photo(s) couldn’t be added.`, margin, footer + 4, 8, false, 0.4);
    } else if (r.photoCount) {
      text(`${r.photoCount} photo(s): open the report in the Norman Flow inbox.`, margin, y - 6, 9, false, 0.4);
    }
    // Footer.
    text(`Norman Flow · City admin inbox · ${madeOn}`, margin, margin - 6, 8, false, 0.4);
    const pageText = `Page ${index + 1} of ${reports.length}`;
    text(pageText, page.width - margin - textWidth(pageText, 8), margin - 6, 8, false, 0.4);

    const stream = ops.join("\n");
    // The page comes after its images (added above), then its content and link.
    const realPage = add("");
    const realContent = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const realAnnot = link ? add(link) : 0;
    objects[realPage - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${images.length ? ` /XObject << ${images.join(" ")} >>` : ""} >> /Contents ${realContent} 0 R${realAnnot ? ` /Annots [${realAnnot} 0 R]` : ""} >>`;
    pageIds.push(realPage);
  });
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  // Write it out: text objects as single bytes, images as their own bytes.
  const parts: Uint8Array[] = [];
  let length = 0;
  const push = (s: string | Uint8Array) => {
    const b = typeof s === "string" ? Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff) : s;
    parts.push(b);
    length += b.length;
  };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(length);
    if (typeof o === "string") push(`${i + 1} 0 obj\n${o}\nendobj\n`);
    else {
      push(`${i + 1} 0 obj\n${o.dict}\nstream\n`);
      push(o.bytes);
      push("\nendstream\nendobj\n");
    }
  });
  const xref = length;
  let tail = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) tail += `${String(off).padStart(10, "0")} 00000 n \n`;
  tail += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  push(tail);
  const out = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
