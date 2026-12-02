/**
 * A tiny PDF writer for the Rankings "Save as PDF" button: a title, a few
 * lines of text, one table over as many pages as needed and a footer with
 * "Page X of Y" on each page, in the standard
 * Helvetica fonts every PDF reader has. Pure TypeScript (no React Native or
 * DOM), so it runs the same on web, iOS, Android and in tests.
 */

export type PdfColumn = {
  label: string;
  width: number;
  align?: "left" | "right";
};

export type PdfTable = {
  title: string;
  /** Short lines under the title (ward, dataset, sort). */
  lines: string[];
  columns: PdfColumn[];
  rows: string[][];
  /** Shown under the table, e.g. when rows were left out to fit one page. */
  note?: string;
  footerLeft: string;
  footerRight: string;
};

const page = { width: 612, height: 792, margin: 40 }; // US Letter, points

// Helvetica and Helvetica-Bold advance widths (1/1000 em) for ASCII 32–126.
const regular = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
  584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
  500, 334, 260, 334, 584,
];
const bold = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584,
  584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
  278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278,
  556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556,
  500, 389, 280, 389, 584,
];
// The few non-ASCII characters the app's text uses, in WinAnsi encoding.
const winAnsi: Record<string, [code: number, width: number]> = {
  "–": [0x96, 556],
  "\u2014": [0x97, 1000],
  "·": [0xb7, 278],
  "’": [0x92, 222],
  "‘": [0x91, 222],
  "“": [0x93, 333],
  "”": [0x94, 333],
  "…": [0x85, 1000],
  é: [0xe9, 556],
  É: [0xe9 - 0x20, 667],
};

/** Text in WinAnsi bytes; arrows become en dashes, anything else unknown "?". */
export function encode(text: string) {
  let out = "";
  for (const ch of text.replace(/→/g, "–")) {
    const code = ch.charCodeAt(0);
    if (code >= 32 && code <= 126) out += ch;
    else if (winAnsi[ch]) out += String.fromCharCode(winAnsi[ch][0]);
    else out += "?";
  }
  return out;
}

export function textWidth(text: string, size: number, isBold = false) {
  const table = isBold ? bold : regular;
  let units = 0;
  for (const ch of text.replace(/→/g, "–")) {
    const code = ch.charCodeAt(0);
    units +=
      code >= 32 && code <= 126 ? table[code - 32] : (winAnsi[ch]?.[1] ?? 556);
  }
  return (units / 1000) * size;
}

/** Shortens text with "…" so it fits the width. */
export function fit(text: string, width: number, size: number, isBold = false) {
  if (textWidth(text, size, isBold) <= width) return text;
  let cut = text;
  while (cut.length && textWidth(cut + "…", size, isBold) > width)
    cut = cut.slice(0, -1);
  return cut.trimEnd() + "…";
}

export const escape = (s: string) => s.replace(/[\\()]/g, (m) => "\\" + m);
export const num = (n: number) => String(Math.round(n * 100) / 100);

/** How many table rows fit on the page with the given number of text lines. */
export function rowsThatFit(lines: number, hasNote = true) {
  const top = page.height - page.margin - 26 - lines * 14 - 12;
  const bottom = page.margin + 24 + (hasNote ? 16 : 0);
  return Math.floor((top - 18 - bottom) / rowHeight);
}
const rowHeight = 13;

/**
 * A table PDF over as many pages as the rows need: the title and lines on
 * page 1, the column headings on every page, the note after the last row,
 * and the footer with "Page X of Y" on every page.
 */
export function buildTablePdf(doc: PdfTable): Uint8Array {
  const { margin } = page;
  const width = page.width - margin * 2;
  // Column positions; the widths are scaled to fill the page width.
  const total = doc.columns.reduce((sum, c) => sum + c.width, 0);
  let cx = margin;
  const cols = doc.columns.map((c) => {
    const w = (c.width / total) * width;
    const col = { ...c, x: cx, w };
    cx += w;
    return col;
  });
  // Split the rows into pages: page 1 has the title and lines above them.
  const firstFits = rowsThatFit(doc.lines.length, true);
  const laterFits = rowsThatFit(0, true) + 2;
  const chunks: string[][][] = [];
  let rest = doc.rows;
  chunks.push(rest.slice(0, firstFits));
  rest = rest.slice(firstFits);
  while (rest.length) {
    chunks.push(rest.slice(0, laterFits));
    rest = rest.slice(laterFits);
  }
  const pageCount = chunks.length;

  const streams = chunks.map((rows, pageIndex) => {
    const ops: string[] = [];
    const text = (
      s: string,
      x: number,
      y: number,
      size: number,
      isBold = false,
      gray = 0,
    ) =>
      ops.push(
        `${num(gray)} g BT /${isBold ? "F2" : "F1"} ${size} Tf ${num(x)} ${num(y)} Td (${escape(encode(s))}) Tj ET`,
      );
    const cell = (
      value: string,
      col: (typeof cols)[number],
      yy: number,
      size: number,
      isBold: boolean,
    ) => {
      const pad = 5;
      const v = fit(value, col.w - pad * 2, size, isBold);
      const tx =
        col.align === "right"
          ? col.x + col.w - pad - textWidth(v, size, isBold)
          : col.x + pad;
      text(v, tx, yy, size, isBold);
    };
    let y = page.height - margin - 18;
    if (pageIndex === 0) {
      text(fit(doc.title, width, 18, true), margin, y, 18, true);
      y -= 8;
      for (const line of doc.lines) {
        y -= 14;
        text(fit(line, width, 10), margin, y, 10, false, 0.3);
      }
      y -= 18;
    } else {
      text(fit(doc.title, width, 11, true), margin, y, 11, true, 0.3);
      y -= 22;
    }
    // Header row on a light gray band.
    ops.push(`0.93 g ${num(margin)} ${num(y - 5)} ${num(width)} 18 re f`);
    for (const col of cols) cell(col.label, col, y, 9, true);
    y -= 18;
    rows.forEach((row, i) => {
      if (i % 2 === 1)
        ops.push(
          `0.97 g ${num(margin)} ${num(y - 4)} ${num(width)} ${rowHeight} re f`,
        );
      cols.forEach((col, j) => cell(row[j] ?? "", col, y, 8.5, j === 0));
      y -= rowHeight;
    });
    ops.push(
      `0.8 G 0.5 w ${num(margin)} ${num(y + rowHeight - 4)} m ${num(margin + width)} ${num(y + rowHeight - 4)} l S`,
    );
    if (doc.note && pageIndex === pageCount - 1)
      text(fit(doc.note, width, 9), margin, y - 6, 9, false, 0.3);
    // Footer: who made it, the date, and Page X of Y.
    const fy = margin;
    text(doc.footerLeft, margin, fy, 8.5, true, 0.25);
    const pageText = `Page ${pageIndex + 1} of ${pageCount}`;
    text(
      pageText,
      page.width / 2 - textWidth(pageText, 8.5) / 2,
      fy,
      8.5,
      false,
      0.25,
    );
    text(
      doc.footerRight,
      page.width - margin - textWidth(doc.footerRight, 8.5),
      fy,
      8.5,
      false,
      0.25,
    );
    return ops.join("\n");
  });

  // Objects: 1 catalog, 2 pages, 3–4 fonts, 5 info, then a page and its
  // content stream for each page.
  const pageObj = (i: number) => 6 + i * 2;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${streams.map((_, i) => `${pageObj(i)} 0 R`).join(" ")}] /Count ${pageCount} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Title (${escape(encode(doc.title))}) /Producer (Norman Flow) >>`,
  ];
  streams.forEach((stream, i) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageObj(i) + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  });
  let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Every character above is a single byte (ASCII or WinAnsi).
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
