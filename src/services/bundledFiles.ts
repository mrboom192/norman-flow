import { Asset } from "expo-asset";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { baseAssets } from "./base-assets.generated";

export type BundledFile = {
  name: string;
  label: string;
  module: number;
  mimeType: string;
  /** Button text; defaults to "Open <label>". */
  buttonLabel?: string;
  /** Extra steps shown in the "Open file" sheet. */
  howTo?: string;
};

/** The ACOG capacity table, a scanned fax (the typed values match it). */
export const acogPdf: BundledFile = {
  name: "ACOG Guidelines for Roadway Capacity vs. Number of Lanes.pdf",
  label: "ACOG capacity guidelines (PDF)",
  module: require("../../assets/data/base/ACOG Guidelines for Roadway Capacity vs. Number of Lanes.pdf"),
  mimeType: "application/pdf",
};

/**
 * The finished segment map for Google Earth and Google My Maps: all 383
 * segments plus the 8 council wards. Download only. It lives outside
 * assets/data/base so startup never reads it as analysis input.
 */
export const finalSegmentsKmz: BundledFile = {
  name: "Final_Segments.kmz",
  label: "Final_Segments.kmz",
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro needs a literal asset reference; Expo's lint only allows common asset types.
  module: require("../../assets/data/downloads/Final_Segments.kmz"),
  mimeType: "application/vnd.google-earth.kmz",
  buttonLabel: "Download segments for Google Earth or My Maps",
  howTo:
    "Google Earth: open the file, or drag it onto earth.google.com. Google My Maps: create a map, choose Import, then pick this file.",
};
/**
 * The City's original traffic count files, one per fiscal year, exactly as
 * received (502 count rows in all). Download only, like the KMZ: in
 * assets/data/base they would be parsed as raw traffic input.
 */
const xlsxType =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const countFile = (year: string, rows: number, module: number) => ({
  name: `ACOG FY${year}.xlsx`,
  label: `ACOG FY${year}.xlsx`,
  module,
  mimeType: xlsxType,
  buttonLabel: `Download ACOG FY${year}.xlsx`,
  howTo: `The City’s FY${year} traffic counts as received: ${rows} count rows. Fiscal years run July 1 to June 30.`,
});
/* eslint-disable @typescript-eslint/no-require-imports -- Metro needs literal asset references. */
export const cityCountFiles: BundledFile[] = [
  countFile("19", 100, require("../../assets/data/downloads/ACOG FY19.xlsx")),
  countFile("21", 100, require("../../assets/data/downloads/ACOG FY21.xlsx")),
  countFile("23", 100, require("../../assets/data/downloads/ACOG FY23.xlsx")),
  countFile("25", 101, require("../../assets/data/downloads/ACOG FY25.xlsx")),
  countFile("26", 101, require("../../assets/data/downloads/ACOG FY26.xlsx")),
];
/**
 * Our tools: the macro-enabled Excel workbook that reruns the rankings, and
 * the step-by-step guide for remaking every file (Google Colab and manual
 * steps). Download only.
 */
export const excelTool: BundledFile = {
  name: "Norman_Flow_Macro_Enabled.xlsm",
  label: "Norman_Flow_Macro_Enabled.xlsm",
  module: require("../../assets/data/downloads/Norman_Flow_Macro_Enabled.xlsm"),
  mimeType: "application/vnd.ms-excel.sheet.macroEnabled.12",
  buttonLabel: "Download for Excel",
  howTo:
    "Open it in Excel on a computer and click Enable Content if a yellow bar appears. On Start Here, click 1. Import data files, then 2. Update Rankings. Excel on phones and the web can view it but can’t run the buttons.",
};
export const colabGuide: BundledFile = {
  name: "Norman Flow Scripted Method (Google Colab).docx",
  label: "Norman Flow Scripted Method (Google Colab).docx",
  module: require("../../assets/data/downloads/Norman Flow Scripted Method (Google Colab).docx"),
  mimeType:
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  buttonLabel: "Download the step-by-step guide (.docx)",
  howTo: "Opens in Word, Pages or Google Docs.",
};
/** The Colab notebook that rebuilds the rankings from the City's raw files. */
export const colabNotebook: BundledFile = {
  name: "Norman_Flow_Rankings_Tool_clean.ipynb",
  label: "Norman_Flow_Rankings_Tool_clean.ipynb",
  module: require("../../assets/data/downloads/Norman_Flow_Rankings_Tool_clean.ipynb"),
  mimeType: "application/x-ipynb+json",
  buttonLabel: "Download notebook (.ipynb)",
  howTo: "Upload it at colab.research.google.com → File → Upload notebook.",
};
/** Each count year ranked on its own (from our Power BI export). */
export const yearlyRankingsCsv: BundledFile = {
  name: "yearly_rankings.csv",
  label: "yearly_rankings.csv",
  module: require("../../assets/data/downloads/yearly_rankings.csv"),
  mimeType: "text/csv",
  buttonLabel: "Download yearly_rankings.csv",
};
/** The 24 ward lists (8 wards × V/C, collisions, combined), shown on /landing. */
export const wardRankingsXlsx: BundledFile = {
  name: "Norman Ward Rankings (24 Lists).xlsx",
  label: "Norman Ward Rankings (24 Lists).xlsx",
  module: require("../../assets/data/downloads/Norman Ward Rankings (24 Lists).xlsx"),
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  buttonLabel: "Download the 24 lists (.xlsx)",
};
/* eslint-enable @typescript-eslint/no-require-imports */
const downloadOnly = [
  finalSegmentsKmz,
  ...cityCountFiles,
  excelTool,
  colabGuide,
  colabNotebook,
  yearlyRankingsCsv,
  wardRankingsXlsx,
];

const mimeTypes: Record<string, string> = {
  csv: "text/csv",
  geojson: "application/geo+json",
  kmz: "application/vnd.google-earth.kmz",
  pdf: "application/pdf",
};

/** A bundled base data file by name, if this build includes it. */
export function bundledDataFile(name: string): BundledFile | undefined {
  const download = downloadOnly.find((f) => f.name === name);
  if (download) return download;
  const asset = baseAssets.find((a) => a.name === name);
  if (!asset) return undefined;
  return {
    name,
    label: name,
    module: asset.module,
    mimeType:
      mimeTypes[name.split(".").pop()!.toLowerCase()] ??
      "application/octet-stream",
  };
}

// iOS uses these to list the apps that can open each file type.
const utis: Record<string, string> = {
  csv: "public.comma-separated-values-text",
  geojson: "public.json",
  kmz: "com.google.earth.kmz",
  pdf: "com.adobe.pdf",
  xlsx: "org.openxmlformats.spreadsheetml.sheet",
  xlsm: "org.openxmlformats.spreadsheetml.sheet.macroenabled",
  docx: "org.openxmlformats.wordprocessingml.document",
  ipynb: "public.json",
};
const extension = (file: BundledFile) =>
  file.name.split(".").pop()!.toLowerCase();

/** Apps people can open each kind of file with, for the "Open in…" sheet. */
export function suggestedApps(file: BundledFile) {
  switch (extension(file)) {
    case "csv":
    case "xlsx":
      return "Excel, Numbers or Google Sheets";
    case "xlsm":
      return "Excel (on a computer, to run its buttons)";
    case "docx":
      return "Word, Pages or Google Docs";
    case "ipynb":
      return "Google Colab or Jupyter";
    case "geojson":
      return "a text editor (Notepad, TextEdit) or a map app (Google Earth, QGIS)";
    case "pdf":
      return "a PDF viewer (Preview, Acrobat, Files)";
    case "kmz":
      return "Google Earth or Google My Maps";
    default:
      return "any app that opens this file type";
  }
}

/**
 * Native: hands the file to the system "Open in…" share sheet (Excel, Numbers,
 * Files, Notes…). Web uses the sheet in components/OpenFileButton instead.
 */
export async function openBundledFile(file: BundledFile) {
  const asset = Asset.fromModule(file.module);
  if (Platform.OS === "web") {
    viewBundledFile(file);
    return;
  }
  await asset.downloadAsync();
  if (!asset.localUri) throw new Error("The bundled file is unavailable.");
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Opening files is unavailable on this device.");
  await Sharing.shareAsync(asset.localUri, {
    mimeType: file.mimeType,
    UTI: utis[extension(file)],
    dialogTitle: `Open ${file.label} in…`,
  });
}

/** Web: the bundled file as a File, ready to share or download. */
export async function loadBundledFile(file: BundledFile) {
  const response = await fetch(Asset.fromModule(file.module).uri);
  if (!response.ok) throw new Error("The bundled file is unavailable.");
  const blob = await response.blob();
  return new File([blob], file.name, { type: file.mimeType });
}

/** Web: whether the device's share sheet can take this file (phones, the installed app, some desktops). */
export function canShareFile(file: File) {
  try {
    return (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      Boolean(navigator.canShare?.({ files: [file] }))
    );
  } catch {
    return false;
  }
}

/**
 * Web: opens the device's share sheet, where people pick Excel, Numbers,
 * Files and so on. Resolves false if they closed it without choosing.
 */
export async function shareFile(file: File, title: string) {
  try {
    await navigator.share({ files: [file], title });
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      return false;
    throw error;
  }
}

/** Web: saves the file; the browser then opens it with the default app on request. */
export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Web: shows the raw file in a new browser tab. */
export function viewBundledFile(file: BundledFile) {
  window.open(Asset.fromModule(file.module).uri, "_blank", "noopener");
}
