// The Excel tool: a notice that updating the rankings needs Excel on a
// computer (a yellow banner on phones and tablets, a small note on computers),
// and its download. On phones and tablets the download asks first, and Copy
// link sends the page to open on a computer.
import * as WebBrowser from "expo-web-browser";
import { ExternalLink, Info, Link2, Monitor } from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { siteUrl } from "../config/cityLinks";
import {
  excelToolDetails,
  excelToolFeatures,
  excelToolNotice as notice,
  excelToolViewerUrl,
} from "../config/excelTool";
import { excelTool } from "../services/bundledFiles";
import { useIsPhoneOrTablet } from "../services/deviceKind";
import { fonts, useTheme } from "../theme";
import { OpenFileButton } from "./OpenFileButton";
import { ExcelWalkthrough } from "./WalkthroughVideo";
import { Button, T } from "./ui";

/** Opens the workbook in Microsoft's web viewer (view only). */
export function openExcelViewer() {
  if (Platform.OS === "web")
    window.open(excelToolViewerUrl, "_blank", "noopener,noreferrer");
  else void WebBrowser.openBrowserAsync(excelToolViewerUrl);
}

/** The Excel tool page's address, to open on a computer. */
export function excelToolLink() {
  const base =
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : siteUrl;
  return `${base}${notice.path}`;
}

export function ExcelToolNotice({
  onCopy,
}: {
  /** Shows Copy link (phones and tablets). */
  onCopy?: () => void;
}) {
  const c = useTheme();
  const mobile = useIsPhoneOrTablet();
  if (!mobile)
    return (
      <View
        style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}
        accessibilityRole="text"
      >
        <Monitor size={16} color={c.muted} style={{ marginTop: 2 }} />
        <T muted size={13} style={{ flex: 1, lineHeight: 19 }}>
          {notice.text}
        </T>
      </View>
    );
  return (
    <View
      accessibilityRole="alert"
      style={{
        gap: 10,
        padding: 14,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: c.noticeBorder,
        backgroundColor: c.noticeFill,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <Info size={20} color={c.onNotice} style={{ marginTop: 1 }} />
        <T size={14} style={{ flex: 1, color: c.onNotice, lineHeight: 20 }}>
          {notice.text}
        </T>
      </View>
      {onCopy && (
        <Pressable
          accessibilityRole="button"
          onPress={onCopy}
          style={({ pressed }) => ({
            alignSelf: "flex-start",
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 14,
            borderRadius: 22,
            borderWidth: 1,
            borderColor: c.noticeBorder,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Link2 size={16} color={c.onNotice} />
          <T size={13} style={{ fontFamily: fonts.bold, color: c.onNotice }}>
            {notice.copyLabel}
          </T>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Notice, file size and date, Download for Excel (asks first on phones and
 * tablets), Open on the web (view only) and status.
 */
export function ExcelToolSection({
  about = excelToolFeatures,
}: {
  about?: string;
}) {
  const mobile = useIsPhoneOrTablet();
  const [status, setStatus] = useState("");
  const copy = async () => {
    const url = excelToolLink();
    try {
      if (Platform.OS === "web" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setStatus(notice.copied);
      } else {
        await Share.share({ message: `Norman Flow Excel tool: ${url}`, url });
        setStatus("");
      }
    } catch {
      setStatus(`Copy this link: ${url}`);
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <ExcelToolNotice onCopy={mobile ? copy : undefined} />
      {!!about && (
        <T muted size={13} style={{ lineHeight: 19 }}>
          {about}
        </T>
      )}
      {/* The Excel walkthrough video (never autoplays). */}
      <ExcelWalkthrough />
      <T muted size={12}>
        Norman_Flow_Macro_Enabled.xlsm · {excelToolDetails()}
      </T>
      <OpenFileButton
        file={excelTool}
        label={notice.downloadLabel}
        confirm={
          mobile
            ? {
                title: notice.confirmTitle,
                body: notice.confirmBody,
                confirmLabel: notice.confirmLabel,
                extra: {
                  label: notice.copyLabel,
                  tone: "default",
                  onPress: () => void copy(),
                },
              }
            : undefined
        }
      />
      <Button
        outline
        icon={ExternalLink}
        label={notice.viewLabel}
        onPress={openExcelViewer}
      />
      {!!status && (
        <T muted size={12} accessibilityLiveRegion="polite">
          {status}
        </T>
      )}
    </View>
  );
}
