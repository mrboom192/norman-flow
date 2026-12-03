import { useState } from "react";
import type { ViewStyle } from "react-native";
import { dialogs, restoreText } from "../config/dialogs";
import { officialYear, restoreLabel } from "../services/dataset";
import { saveToCloud } from "../services/cloud/session";
import { cleanVersionName } from "../services/savedVersions";
import { differsFromOriginal, useFlow } from "../store/useFlow";
import { ConfirmDialog } from "./ConfirmDialog";
import { Sheet } from "./Sheet";
import { Button, Input, T } from "./ui";

/** "Before restore – Nov 29": the suggested name for the save-first copy. */
export function beforeRestoreName(now = new Date()) {
  const day = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return `Before restore – ${day}`;
}

/** "Restore official rankings (FY27)": the label for the current official base. */
export function useRestoreLabel() {
  return restoreLabel(useFlow((s) => s.files));
}

/**
 * Restore official rankings: drops imported files and overrides and reruns on
 * the official base everyone shares (the latest finalized version, or the
 * bundled FY26 files before any; saved versions are kept). When the rankings on
 * screen differ from the original, it first offers Save and restore (name,
 * save to Saved versions, or the account when signed in, then restore),
 * a red Restore without saving, or Cancel. When nothing has changed it only
 * says so. Returns `ask` to start and the `dialog` to render. Used by Menu,
 * the import screen and the dataset banner. `onDone` gets the saved
 * version's name when one was saved.
 */
export function useRestoreOriginal(onDone?: (savedName?: string) => void) {
  const restoreOfficial = useFlow((s) => s.restoreOfficial);
  const year = officialYear(useFlow((s) => s.files));
  const [step, setStep] = useState<"" | "choose" | "name" | "already">("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => {
    setStep("");
    setError("");
  };
  const restore = (savedName?: string) => {
    close();
    restoreOfficial();
    onDone?.(savedName);
  };
  const saveAndRestore = async () => {
    const clean = cleanVersionName(name);
    if (!clean || busy) return;
    setBusy(true);
    setError("");
    try {
      // Signed in: saved to the account, so it syncs like any other version.
      if (useFlow.getState().cloudUser) await saveToCloud(clean);
      else useFlow.getState().saveVersion(clean);
      restore(clean);
    } catch (e) {
      setError(
        `Couldn’t save: ${e instanceof Error ? e.message : String(e)} Nothing was restored.`,
      );
    } finally {
      setBusy(false);
    }
  };
  const text = year === "FY26" ? dialogs.restoreOriginal : restoreText(year);
  const dialog = (
    <>
      <ConfirmDialog
        visible={step === "choose"}
        title={text.title}
        body={text.body}
        onDismiss={close}
        actions={[
          {
            label: text.save,
            tone: "default",
            onPress: () => {
              setName(beforeRestoreName());
              setStep("name");
            },
          },
          // Red: it removes imported files without keeping a copy.
          {
            label: text.confirm,
            tone: "destructive",
            onPress: () => restore(),
          },
          { label: "Cancel", tone: "cancel", onPress: close },
        ]}
      />
      <ConfirmDialog
        visible={step === "already"}
        title={text.alreadyOriginal}
        body=""
        onDismiss={close}
        actions={[{ label: "OK", tone: "default", onPress: close }]}
      />
      <Sheet
        title="Save current rankings"
        visible={step === "name"}
        onClose={close}
      >
        <T muted size={13}>
          {useFlow.getState().cloudUser
            ? `Saved to your account, then the official ${year} rankings come back.`
            : `Saved in Saved versions on this device, then the official ${year} rankings come back.`}
        </T>
        <Input
          autoFocus
          placeholder="Name, e.g. FY27 draft"
          accessibilityLabel="Version name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={saveAndRestore}
          returnKeyType="done"
          maxLength={60}
        />
        <Button
          label={busy ? "Saving…" : text.save}
          disabled={busy || !cleanVersionName(name)}
          onPress={saveAndRestore}
        />
        <Button outline label="Cancel" onPress={close} />
        {!!error && (
          <T size={13} accessibilityLiveRegion="polite">
            {error}
          </T>
        )}
      </Sheet>
    </>
  );
  return {
    ask: () =>
      setStep(differsFromOriginal(useFlow.getState()) ? "choose" : "already"),
    dialog,
  };
}

/** Red Reset custom column aliases, with a confirmation first. */
export function ResetAliasesButton({ style }: { style?: ViewStyle }) {
  const aliases = useFlow((s) => s.aliases),
    set = useFlow((s) => s.set),
    [open, setOpen] = useState(false);
  return (
    <>
      <Button
        danger
        label="Reset custom column aliases"
        disabled={!Object.keys(aliases).length}
        onPress={() => setOpen(true)}
        style={style}
      />
      <ConfirmDialog
        visible={open}
        title={dialogs.resetAliases.title}
        body={dialogs.resetAliases.body}
        onDismiss={() => setOpen(false)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setOpen(false) },
          {
            label: dialogs.resetAliases.confirm,
            tone: "destructive",
            onPress: () => {
              setOpen(false);
              set({ aliases: {} });
            },
          },
        ]}
      />
    </>
  );
}
