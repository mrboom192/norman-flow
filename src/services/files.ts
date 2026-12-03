import * as DocumentPicker from "expo-document-picker";
import * as XLSX from "xlsx";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { readPrepared } from "../analysis/parse/prepared";
import {
  excelToolAsResultsFile,
  isExcelToolWorkbook,
} from "../analysis/parse/excelTool";
import {
  rankingsName,
  segmentLayer,
  wardLayer,
  crashLayer,
  preparedParserVersion,
} from "../analysis/prepared";
import { type CrashPoint, emptyInputs } from "../analysis/types";
import { Aliases } from "../analysis/parse/columns";
import { parseKml } from "../analysis/parse/kml";
import { parseWorkbook } from "../analysis/parse/workbook";
import { detectSheet } from "../analysis/rawUpdate";
import { DatasetFile } from "../store/useFlow";
export type Picked = { name: string; bytes: Uint8Array };
export async function pickFiles(
  onRead?: (name: string, index: number, total: number) => Promise<void>,
): Promise<Picked[]> {
  const result = await DocumentPicker.getDocumentAsync({
    multiple: true,
    type: "*/*",
    copyToCacheDirectory: true,
  });
  if (result.canceled) return [];
  const files: Picked[] = [];
  for (const [index, asset] of result.assets.entries()) {
    await onRead?.(asset.name, index + 1, result.assets.length);
    const bytes =
      Platform.OS === "web"
        ? new Uint8Array(
            (await (asset.file
              ? asset.file.arrayBuffer()
              : fetch(asset.uri).then((r) => r.arrayBuffer()))) as ArrayBuffer,
          )
        : await new File(asset.uri).bytes();
    files.push({ name: asset.name, bytes });
  }
  return files;
}
/** The message for any file that isn't ours: honest, and nothing changes. */
export const notOursMessage =
  "This file isn’t a Norman Flow file, so nothing was changed. Choose a new year of traffic counts, a police crash export, the Norman Flow Excel tool or a Norman map file.";
/** Largest file read (bigger files are refused before reading). */
export const maxUploadBytes = 40 * 1024 * 1024;

/** A plain message for a file the app won't read; nothing is kept from it. */
export class UploadRejected extends Error {}

const startsWith = (bytes: Uint8Array, sig: number[]) =>
  sig.every((b, i) => bytes[i] === b);
/** What the bytes really are (not the name): zip (xlsx, xlsm, kmz), OLE (xls or an encrypted workbook), text, or other. */
export function fileContents(bytes: Uint8Array) {
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "zip";
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return "ole";
  const head = bytes.subarray(0, 4096);
  // Text: no NUL bytes and mostly printable.
  if (head.length && !head.includes(0)) {
    let printable = 0;
    for (const b of head) if (b === 9 || b === 10 || b === 13 || (b >= 32 && b !== 127)) printable++;
    if (printable / head.length > 0.95) return "text";
  }
  return "other";
}

/**
 * Checks a file before reading it: not empty, not too large, contents that
 * match its type, and not password-protected. Throws UploadRejected with a
 * clear message.
 */
export function checkUpload(file: Picked) {
  if (!file.bytes.length)
    throw new UploadRejected(`${file.name} is empty, so nothing was changed.`);
  if (file.bytes.length > maxUploadBytes)
    throw new UploadRejected(
      `${file.name} is larger than ${maxUploadBytes / 1024 / 1024} MB, so it wasn’t read and nothing was changed.`,
    );
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const kind = fileContents(file.bytes);
  const expected: Record<string, string[]> = {
    xlsx: ["zip", "ole"],
    xlsm: ["zip", "ole"],
    xls: ["ole", "zip", "text"],
    kmz: ["zip"],
    csv: ["text"],
    geojson: ["text"],
    json: ["text"],
    kml: ["text"],
  };
  if (!expected[ext]) throw new UploadRejected(notOursMessage);
  if (!expected[ext].includes(kind))
    throw new UploadRejected(
      `${file.name} doesn’t contain what a .${ext} file should, so nothing was changed. ${notOursMessage.replace(/^This file isn’t a Norman Flow file, so nothing was changed\. /, "")}`,
    );
  // An encrypted .xlsx is an OLE container holding "EncryptedPackage".
  if ((ext === "xlsx" || ext === "xlsm") && kind === "ole") {
    const text = new TextDecoder("utf-16le").decode(file.bytes.subarray(0, 65536));
    if (text.includes("EncryptedPackage") || text.includes("EncryptionInfo"))
      throw new UploadRejected(
        `${file.name} is password-protected. Save it without a password, then choose it again. Nothing was changed.`,
      );
  }
}

/**
 * Which official file this is, by name or by content, so a renamed export
 * (e.g. "norman_flow_rankings (2027).csv") is still recognized.
 */
export function detectPrepared(file: Picked): string | undefined {
  if ([rankingsName, segmentLayer, wardLayer, crashLayer].includes(file.name))
    return file.name;
  if (/\.(csv|xlsx|xls)$/i.test(file.name)) {
    try {
      const book = XLSX.read(file.bytes, { type: "array", sheetRows: 2 });
      const [header = []] = XLSX.utils.sheet_to_json<string[]>(
        book.Sheets[book.SheetNames[0]],
        { header: 1 },
      );
      const columns = new Set(header.map((h) => String(h).trim()));
      // The Excel tool's results file always has a key and ward_ranks column.
      if (
        columns.has("key") &&
        (columns.has("ward_ranks") || columns.has("vc"))
      )
        return rankingsName;
    } catch {
      return undefined;
    }
  }
  if (/\.(geo)?json$/i.test(file.name)) {
    const feature = JSON.parse(new TextDecoder().decode(file.bytes))
      ?.features?.[0];
    const type = feature?.geometry?.type,
      props = feature?.properties ?? {};
    if (type === "LineString" && "key" in props) return segmentLayer;
    if (/Polygon/.test(type ?? "") && "ward_num" in props) return wardLayer;
    if (type === "Point" && "on_study_segment" in props) return crashLayer;
  }
  return undefined;
}

/** " · 2016–2026" from the points' known years, or "" when none are known. */
export function crashYears(points: CrashPoint[]) {
  const years = points.map((p) => p.year).filter((y) => y > 0);
  if (!years.length) return "";
  const first = Math.min(...years),
    last = Math.max(...years);
  return ` · ${first === last ? first : `${first}–${last}`}`;
}

export async function parseFile(
  file: Picked,
  aliases: Aliases = {},
  kind?: "traffic" | "collisions",
  onProgress?: (percent: number) => void,
  { advanced = true }: { advanced?: boolean } = {},
): Promise<DatasetFile> {
  checkUpload(file);
  const data = emptyInputs();
  let rawSheets;
  let raw: DatasetFile["raw"];
  // The Excel tool workbook itself (.xlsm/.xlsx): read its ranking sheets
  // into the same data as norman_flow_rankings.csv.
  const excelTool =
    /\.(xlsm|xlsx)$/i.test(file.name) && isExcelToolWorkbook(file.bytes);
  const prepared = excelTool ? undefined : detectPrepared(file);
  if (excelTool)
    Object.assign(
      data,
      readPrepared(excelToolAsResultsFile(file.bytes).bytes, rankingsName),
    );
  else if (prepared)
    // Records use the canonical layer name so joins work for renamed files.
    Object.assign(data, readPrepared(file.bytes, prepared));
  else if (/\.(kmz|kml)$/i.test(file.name)) {
    if (!advanced) throw new UploadRejected(notOursMessage);
    Object.assign(data, await parseKml(file.bytes, file.name, onProgress));
  } else if (/\.(xlsx|xls|csv)$/i.test(file.name)) {
    if (!advanced) {
      // New raw data, whatever the file is called: a year of traffic counts
      // or a crash export, recognized by its columns and values.
      raw = detectRawUpload(file);
    }
    const parsed = advanced
      ? parseWorkbook(file.bytes, file.name, aliases, kind)
      : { traffic: [], collisions: [], rawSheets: undefined };
    if (raw) {
      // Kept only until the import is confirmed or cancelled; the app saves
      // the re-ranked results, never the file's rows.
    } else if (advanced) {
      data.traffic = parsed.traffic;
      data.collisions = parsed.collisions;
      rawSheets = parsed.rawSheets;
    }
  } else throw new UploadRejected(notOursMessage);
  const summary = [
    raw?.kind === "counts"
      ? `${raw.year ? `FY${raw.year}` : "New"} traffic counts · ${raw.rows.length.toLocaleString()} rows`
      : "",
    raw?.kind === "crashes"
      ? `Crash data · ${raw.rows.length.toLocaleString()} rows`
      : "",
    data.crashPoints?.length
      ? `${data.crashPoints.length.toLocaleString()} crash locations${crashYears(data.crashPoints)}`
      : "",
    data.summaries?.length
      ? `${data.summaries.length} ranked segments (${excelTool ? "Excel tool" : "results file"})`
      : "",
    data.segments.length
      ? `${data.segments.length.toLocaleString()} segments`
      : "",
    data.wards.length
      ? `${new Set(data.wards.map((w) => w.id)).size} ward boundaries`
      : "",
    data.traffic.length
      ? `${data.traffic.length.toLocaleString()} traffic counts`
      : "",
    data.collisions.length
      ? `${data.collisions.length.toLocaleString()} collision rows`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    source: "uploaded",
    name: file.name,
    type: file.name.split(".").pop()!.toUpperCase(),
    data,
    rawSheets,
    raw,
    summary,
    parserVersion: preparedParserVersion,
    importedAt: new Date().toISOString(),
    visible: true,
  };
}

/**
 * A raw count or crash file, from its contents. Every sheet is checked; the
 * first that holds counts or crashes is used. Anything else is rejected with
 * the honest message (and "looks like raw traffic data" only when it really
 * has count or volume columns).
 */
export function detectRawUpload(file: Picked): NonNullable<DatasetFile["raw"]> {
  let book: XLSX.WorkBook;
  try {
    book = XLSX.read(file.bytes, { type: "array", cellDates: false, raw: false });
  } catch (e) {
    const text = e instanceof Error ? e.message : String(e);
    throw new UploadRejected(
      /password|encrypt/i.test(text)
        ? `${file.name} is password-protected. Save it without a password, then choose it again. Nothing was changed.`
        : notOursMessage,
    );
  }
  let trafficLike = false;
  let reason = "";
  for (const name of book.SheetNames) {
    // Blank rows are kept (and skipped later) so every row number in the
    // import report is the row in the admin's own file.
    const ws = book.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: true,
      defval: "",
      blankrows: true,
    });
    if (!rows.some((r) => r.some((c) => String(c ?? "").trim()))) continue;
    const firstRow = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r + 1 : 1;
    const found = detectSheet(rows, name, file.name, firstRow);
    if (found.kind === "counts" || found.kind === "crashes") {
      if (!found.rows.length)
        throw new UploadRejected(`${file.name} has the right columns but no rows, so nothing was changed.`);
      return found.kind === "counts"
        ? { kind: "counts", rows: found.rows, year: found.year, yearFrom: found.yearFrom, sheet: name }
        : { kind: "crashes", rows: found.rows, sheet: name };
    }
    trafficLike ||= found.trafficLike;
    reason ||= found.reason;
  }
  if (!book.SheetNames.some((n) => XLSX.utils.sheet_to_json(book.Sheets[n], { header: 1 }).length))
    throw new UploadRejected(`${file.name} is empty, so nothing was changed.`);
  throw new UploadRejected(
    trafficLike
      ? `${file.name} looks like raw traffic data, but ${reason.charAt(0).toLowerCase()}${reason.slice(1)} Nothing was changed.`
      : notOursMessage,
  );
}
