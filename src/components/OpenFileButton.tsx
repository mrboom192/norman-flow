import { Download, ExternalLink, FileText, Share2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import {
  type BundledFile,
  canShareFile,
  downloadFile,
  loadBundledFile,
  openBundledFile,
  shareFile,
  suggestedApps,
  viewBundledFile,
} from "../services/bundledFiles";
import { fonts } from "../theme";
import { ConfirmDialog, type DialogAction } from "./ConfirmDialog";
import { Sheet } from "./Sheet";
import { Button, T } from "./ui";
import { useIsAdmin } from "../store/useFlow";

/** A raw data file (not a document): shown to City admins only. */
export const isRawDataFile = (file: { name: string }) =>
  /\.(csv|geojson|json|kmz|kml|xlsx|xlsm|xls|ipynb|docx)$/i.test(file.name);

/**
 * "Open …" for a file bundled with the app. Native apps go straight to the
 * system "Open in…" sheet. On the web (and the installed PWA) it opens a sheet
 * with Open in another app (the device share sheet: Excel, Numbers, Files…),
 * Download (opens with the default app) and View in the browser.
 */
export function OpenFileButton({
  file,
  label = file.buttonLabel ?? `Open ${file.label}`,
  confirm,
}: {
  file: BundledFile;
  label?: string;
  /** Ask first (e.g. the Excel tool on a phone), with an optional extra choice. */
  confirm?: {
    title: string;
    body: string;
    confirmLabel: string;
    extra?: DialogAction;
  };
}) {
  const admin = useIsAdmin();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState("");
  const report = (e: unknown) =>
    setMessage(e instanceof Error ? e.message : String(e));
  const go = () => {
    setMessage("");
    if (Platform.OS === "web") setOpen(true);
    else openBundledFile(file).catch(report);
  };
  // The raw data files (CSV, GeoJSON, KMZ, spreadsheets, the notebook and
  // its guide) are for City admins; the ACOG PDF is for everyone.
  if (isRawDataFile(file) && !admin) return null;
  return (
    <View style={{ gap: 6 }}>
      <Button
        outline
        icon={FileText}
        label={label}
        onPress={() => (confirm ? setAsking(true) : go())}
      />
      {confirm && (
        <ConfirmDialog
          visible={asking}
          title={confirm.title}
          body={confirm.body}
          onDismiss={() => setAsking(false)}
          actions={[
            {
              label: confirm.confirmLabel,
              tone: "default",
              onPress: () => {
                setAsking(false);
                go();
              },
            },
            ...(confirm.extra
              ? [
                  {
                    ...confirm.extra,
                    onPress: () => {
                      setAsking(false);
                      confirm.extra!.onPress();
                    },
                  },
                ]
              : []),
            {
              label: "Cancel",
              tone: "cancel",
              onPress: () => setAsking(false),
            },
          ]}
        />
      )}
      {!!message && <T size={12}>{message}</T>}
      {Platform.OS === "web" && (
        <Sheet
          title={
            file.buttonLabel?.startsWith("Download")
              ? "Download file"
              : "Open file"
          }
          visible={open}
          onClose={() => setOpen(false)}
        >
          {open && (
            <OpenFileChoices file={file} onDone={() => setOpen(false)} />
          )}
        </Sheet>
      )}
    </View>
  );
}

function OpenFileChoices({
  file,
  onDone,
}: {
  file: BundledFile;
  onDone: () => void;
}) {
  const [ready, setReady] = useState<File | null>(null);
  const [error, setError] = useState("");
  // Load the file as soon as the sheet opens: browsers only allow the share
  // sheet right after a tap, so it must be ready when "Open in" is pressed.
  useEffect(() => {
    let live = true;
    loadBundledFile(file)
      .then((f) => live && setReady(f))
      .catch(
        (e) => live && setError(e instanceof Error ? e.message : String(e)),
      );
    return () => {
      live = false;
    };
  }, [file]);
  const share = ready ? canShareFile(ready) : false;
  // Phones share first; computers download first.
  const touch =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: coarse)").matches;
  const apps = suggestedApps(file);
  const shareChoice = share && (
    <Choice
      key="share"
      primary={touch}
      icon={Share2}
      label="Open in another app…"
      hint={`Choose ${apps} from your device’s menu.`}
      onPress={() =>
        shareFile(ready!, file.label)
          .then((done) => done && onDone())
          .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      }
    />
  );
  const downloadChoice = (
    <Choice
      key="download"
      primary={!touch || !share}
      icon={Download}
      label="Download"
      hint={`Saves ${file.name}. Open it from your downloads with ${apps}.`}
      disabled={!ready}
      onPress={() => {
        downloadFile(ready!);
        onDone();
      }}
    />
  );
  return (
    <View style={{ gap: 14 }}>
      <T size={14} style={{ lineHeight: 20 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {file.label}
        </T>{" "}
        opens in {apps}.
      </T>
      {!!file.howTo && (
        <T muted size={13} style={{ lineHeight: 19 }}>
          {file.howTo}
        </T>
      )}
      {!ready && !error && (
        <T muted size={13}>
          Preparing the file…
        </T>
      )}
      {touch ? [shareChoice, downloadChoice] : [downloadChoice, shareChoice]}
      {/* Zipped files (KMZ, XLSX) can't be read in a browser tab. */}
      {!/\.(kmz|xlsx|xlsm|docx|ipynb)$/i.test(file.name) && (
        <Choice
          icon={ExternalLink}
          label="View in the browser"
          hint="Shows the file as it is, in a new tab."
          onPress={() => {
            viewBundledFile(file);
            onDone();
          }}
        />
      )}
      {!!error && <T size={12}>{error}</T>}
    </View>
  );
}

function Choice({
  icon,
  label,
  hint,
  onPress,
  primary = false,
  disabled = false,
}: {
  icon: typeof Download;
  label: string;
  hint: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Button
        icon={icon}
        label={label}
        outline={!primary}
        disabled={disabled}
        onPress={onPress}
      />
      <T muted size={12} style={{ textAlign: "center" }}>
        {hint}
      </T>
    </View>
  );
}
