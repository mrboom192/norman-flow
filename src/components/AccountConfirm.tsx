// The questions before signing out or deleting the account, used everywhere
// those buttons appear (account page, account sheet, Menu → Account and
// Saved versions). Sign out: "Sign out now?" (Sign out / Cancel). Delete:
// "You are about to delete your account." (Continue / Cancel), then "Are you
// sure…? This cannot be undone." (a red Delete account / Cancel). Only that
// last button deletes.
import { useState } from "react";
import { dialogs } from "../config/dialogs";
import { ConfirmDialog } from "./ConfirmDialog";

export function useSignOutConfirm(onSignOut: () => void) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return {
    ask: () => setOpen(true),
    dialog: (
      <ConfirmDialog
        visible={open}
        title={dialogs.signOut.title}
        body=""
        onDismiss={close}
        actions={[
          {
            label: dialogs.signOut.confirm,
            tone: "default",
            onPress: () => {
              close();
              onSignOut();
            },
          },
          { label: "Cancel", tone: "cancel", onPress: close },
        ]}
      />
    ),
  };
}

export function useDeleteAccountConfirm(onDelete: () => void) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const close = () => setStep(0);
  const d = dialogs.deleteAccount;
  return {
    ask: () => setStep(1),
    dialog: (
      <>
        <ConfirmDialog
          visible={step === 1}
          title={d.first}
          body=""
          onDismiss={close}
          actions={[
            { label: d.next, tone: "default", onPress: () => setStep(2) },
            { label: "Cancel", tone: "cancel", onPress: close },
          ]}
        />
        <ConfirmDialog
          visible={step === 2}
          title={d.second}
          body=""
          onDismiss={close}
          actions={[
            {
              label: d.confirm,
              tone: "destructive",
              onPress: () => {
                close();
                onDelete();
              },
            },
            { label: "Cancel", tone: "cancel", onPress: close },
          ]}
        />
      </>
    ),
  };
}
