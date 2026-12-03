// Import reports: kept on the server for City admins (public.import_reports,
// supabase/migrations/20261207_import_reports.sql; every rule checks
// is_admin()), plus this visit's previews and any report the server couldn't
// take yet (in memory, never saved on the device: a report can hold every
// row of a 25,000-row file). The admin's file itself is never stored.
import * as XLSX from "xlsx";
import { create } from "zustand";
import {
  type ImportReport,
  type ImportReportBody,
  reportFileBase,
  reportCsv,
  reportSummary,
  type ReportSummary,
  rowColumn,
  sheetName,
  summaryRows,
} from "../analysis/importReport";
import type { RawPreview } from "./rawImport";
import { getSupabase } from "./cloud/client";
import { download } from "./download";

export type ReportListItem = {
  id: string;
  fileName: string;
  kind: "counts" | "crashes";
  importedAt: string;
  importedBy?: string;
  summary: ReportSummary;
  /** Only on this device: the server didn't take it (yet). */
  local?: boolean;
};

type State = {
  /** Previews on the import screen, by file name (not imported yet). */
  drafts: Record<string, ImportReport>;
  /** Imported this visit but not on the server (signed out, offline, or the SQL isn't run). */
  unsaved: ImportReport[];
  /** Reports opened this visit, by id. */
  cache: Record<string, ImportReport>;
  /** Why the last import's reports aren't on the server (shown on Import reports). */
  saveError: string;
};
export const useImportReports = create<State>()(() => ({
  drafts: {},
  unsaved: [],
  cache: {},
  saveError: "",
}));

export const tableMissing =
  "Import reports need a database update: run supabase/migrations/20261207_import_reports.sql in the Supabase SQL editor.";
const missing = (e: { code?: string; message?: string } | null) =>
  !!e && (["42P01", "PGRST205", "PGRST204", "42703"].includes(e.code ?? "") || /import_reports/.test(e.message ?? ""));

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/** The import screen's previews as draft reports (replaces the old drafts). */
export function setDrafts(previews: RawPreview[], sheets: Record<string, string | undefined>) {
  const now = new Date().toISOString();
  const drafts: Record<string, ImportReport> = {};
  for (const p of previews) {
    const body: ImportReportBody | undefined = p.report?.detail;
    if (!body) continue;
    drafts[p.name] = {
      ...body,
      sheet: sheets[p.name] ?? body.sheet,
      id: `preview:${p.name}`,
      fileName: p.name,
      importedAt: now,
      status: "preview",
    };
  }
  useImportReports.setState({ drafts });
}

/** A report by id: a draft ("preview:<file>"), this visit's, or from the server (admins only). */
export async function loadImportReport(id: string): Promise<ImportReport> {
  const s = useImportReports.getState();
  if (id.startsWith("preview:")) {
    const d = s.drafts[id.slice("preview:".length)];
    if (d) return d;
    throw new Error("This preview is gone. Open Add new data again to see it.");
  }
  const local = s.cache[id] ?? s.unsaved.find((r) => r.id === id);
  if (local) return local;
  const client = getSupabase();
  if (!client) throw new Error("Sign in as a City admin to open import reports.");
  const { data, error } = await client
    .from("import_reports")
    .select("id, created_at, created_by_name, file_name, report")
    .eq("id", id)
    .maybeSingle();
  if (missing(error)) throw new Error(tableMissing);
  if (error) throw new Error(error.message);
  if (!data) throw new Error("This report isn’t available. It may have been deleted, or this account isn’t a City admin.");
  const row = data as { id: string; created_at: string; created_by_name: string | null; file_name: string; report: ImportReportBody };
  const report: ImportReport = {
    ...row.report,
    id: row.id,
    fileName: row.file_name,
    importedAt: row.created_at,
    importedBy: row.created_by_name ?? undefined,
    status: "imported",
  };
  useImportReports.setState((x) => ({ cache: { ...x.cache, [id]: report } }));
  return report;
}

/**
 * Saves the drafts for the files just imported. Returns the ids (in file
 * order) and, when the server didn't take them, why; those stay listed on
 * this device for this visit.
 */
export async function saveImportReports(fileNames: string[]) {
  const s = useImportReports.getState();
  const now = new Date().toISOString();
  const reports = fileNames
    .map((name) => s.drafts[name])
    .filter((r): r is ImportReport => !!r)
    .map((r) => ({ ...r, id: newId(), importedAt: now, status: "imported" as const }));
  if (!reports.length) return { ids: [] as { id: string; fileName: string }[], error: undefined };
  const ids = reports.map((r) => ({ id: r.id, fileName: r.fileName }));
  const keep = (error: string) => {
    useImportReports.setState((x) => ({ unsaved: [...reports, ...x.unsaved], drafts: {}, saveError: error }));
    return { ids, error };
  };
  const client = getSupabase();
  if (!client) return keep("Not saved to the server: sign in as a City admin. It’s kept on this device until you close the app.");
  const { error } = await client.from("import_reports").insert(
    reports.map(({ id, fileName, kind, importedAt: _at, importedBy: _by, status: _st, ...body }) => ({
      id,
      file_name: fileName,
      kind,
      summary: reportSummary({ ...body, kind }),
      report: { ...body, kind },
    })),
  );
  if (error)
    return keep(
      missing(error)
        ? `${tableMissing} It’s kept on this device until you close the app.`
        : `Not saved to the server (${error.message}). It’s kept on this device until you close the app.`,
    );
  useImportReports.setState((x) => ({
    drafts: {},
    saveError: "",
    cache: Object.fromEntries([...Object.entries(x.cache), ...reports.map((r) => [r.id, r] as const)]),
  }));
  return { ids, error: undefined };
}

/** Every import report, newest first: the server's, plus this visit's unsaved ones. */
export async function listImportReports(): Promise<{ items: ReportListItem[]; error?: string }> {
  const unsaved: ReportListItem[] = useImportReports.getState().unsaved.map((r) => ({
    id: r.id,
    fileName: r.fileName,
    kind: r.kind,
    importedAt: r.importedAt,
    summary: reportSummary(r),
    local: true,
  }));
  const client = getSupabase();
  if (!client) return { items: unsaved, error: unsaved.length ? undefined : "Sign in as a City admin to see import reports." };
  const { data, error } = await client
    .from("import_reports")
    .select("id, created_at, created_by_name, file_name, kind, summary")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return { items: unsaved, error: missing(error) ? tableMissing : error.message };
  const server = (data ?? []).map(
    (r: { id: string; created_at: string; created_by_name: string | null; file_name: string; kind: "counts" | "crashes"; summary: ReportSummary }) => ({
      id: r.id,
      fileName: r.file_name,
      kind: r.kind,
      importedAt: r.created_at,
      importedBy: r.created_by_name ?? undefined,
      summary: r.summary,
    }),
  );
  return {
    items: [...unsaved, ...server].sort((a, b) => b.importedAt.localeCompare(a.importedAt)),
  };
}

// ---- Downloads --------------------------------------------------------------
/** The report as an Excel workbook: Summary, Used, then one sheet per reason. */
export async function reportWorkbook(r: ImportReport): Promise<Uint8Array> {
  const book = XLSX.utils.book_new();
  const taken = new Set<string>();
  const add = (title: string, rows: unknown[][], cols?: number[]) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    if (cols) sheet["!cols"] = cols.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(book, sheet, sheetName(title, taken));
  };
  add("Summary", summaryRows(r), [34, 40]);
  for (const g of [r.used, ...r.skipped])
    add(
      g.title,
      [[g.note], g.columns, ...g.rows],
      g.columns.map((c) => (c === rowColumn ? 16 : /Segment$/.test(c) ? 40 : 18)),
    );
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

export async function downloadReportExcel(r: ImportReport) {
  await download(await reportWorkbook(r), `${reportFileBase(r)}.xlsx`);
}

export async function downloadReportCsv(r: ImportReport) {
  await download(new TextEncoder().encode(reportCsv(r)), `${reportFileBase(r)}.csv`, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
  });
}
