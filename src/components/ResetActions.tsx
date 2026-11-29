import { useState } from "react";
import type { ViewStyle } from "react-native";
import { dialogs } from "../config/dialogs";
import { useFlow } from "../store/useFlow";
import { ConfirmDialog } from "./ConfirmDialog";
import { Button } from "./ui";

/**
 * Restore original rankings, after a Restore / Cancel confirmation: drops
 * imported files and overrides and reruns on the bundled FY26 files (saved
 * versions are kept). Returns `ask` to open the dialog and the `dialog` to
 * render. Used by Menu, the import screen and the dataset banner.
 */
export function useRestoreOriginal(onDone?: () => void) {
  const restoreOfficial = useFlow((s) => s.restoreOfficial),
    [open, setOpen] = useState(false);
  const dialog = (
    <ConfirmDialog
      visible={open}
      title={dialogs.restoreOriginal.title}
      body={dialogs.restoreOriginal.body}
      onDismiss={() => setOpen(false)}
      actions={[
        { label: "Cancel", tone: "cancel", onPress: () => setOpen(false) },
        {
          label: dialogs.restoreOriginal.confirm,
          // Red: it removes imported files.
          tone: "destructive",
          onPress: () => {
            setOpen(false);
            restoreOfficial();
            onDone?.();
          },
        },
      ]}
    />
  );
  return { ask: () => setOpen(true), dialog };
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
