// Wording for confirmation dialogs, kept in one place so the team can edit it.
/**
 * Restore's wording for the official base it goes back to ("FY27" once an
 * admin finalizes FY27; the bundled FY26 data until then).
 */
export function restoreText(year: string) {
  return {
    title: "Save your current rankings first?",
    body: `Restoring goes back to the official ${year} rankings. Imported files will be removed. Saved versions are kept.`,
    save: "Save and restore",
    confirm: "Restore without saving",
    alreadyOriginal: `You’re already on the official ${year} rankings.`,
  };
}

export const dialogs = {
  // Sign out takes 2 steps: this question, then Sign out.
  signOut: {
    title: "Sign out now?",
    confirm: "Sign out",
  },
  // Delete account takes 3 taps: Delete account, Continue, then the red
  // Delete account in the second question.
  deleteAccount: {
    first: "You are about to delete your account.",
    next: "Continue",
    second:
      "Are you sure you want to delete your account? This cannot be undone.",
    confirm: "Delete account",
  },
  restoreOriginal: restoreText("FY26"),
  demoReset: {
    title: "Reset this device for a demo?",
    body: "This clears uploaded files, Compare versions, tour progress, Home pins and recently viewed roads, and appearance, map and list settings on this device only. The FY26 rankings come back. Your account, saved versions and anything saved to your account are not changed.",
    confirm: "Reset this device",
    done: "This device is reset.",
  },
  resetAliases: {
    title: "Reset column aliases?",
    body: "Doing this will reset all custom column aliases to their default names.",
    confirm: "Reset",
  },
  resetCapacities: {
    title: "Reset capacities?",
    body: "This will replace the values in the editor with the default ACOG capacities. If you have unsaved changes, save them first (Save or Save as new) or they will be lost.",
    saveFirst: "Save first",
    confirm: "Reset",
  },
  deletePreset: {
    title: "Delete this preset?",
    body: "The preset's capacities will be removed from this device. Our baseline rankings are preserved.",
    confirm: "Delete",
  },
} as const;
