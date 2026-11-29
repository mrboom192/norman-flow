import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
const xlsx = {
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  UTI: "org.openxmlformats.spreadsheetml.sheet",
};
export const pdfType = { mimeType: "application/pdf", UTI: "com.adobe.pdf" };

/** Saves bytes as a file: a download on web, the share sheet on phones. */
export async function download(
  bytes: Uint8Array,
  name: string,
  type: { mimeType: string; UTI: string } = xlsx,
) {
  if (Platform.OS === "web") {
    const blob = new Blob([bytes as BlobPart], { type: type.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    file.write(bytes);
    if (await Sharing.isAvailableAsync())
      await Sharing.shareAsync(file.uri, type);
    else throw new Error("Sharing is unavailable on this device.");
  }
}
