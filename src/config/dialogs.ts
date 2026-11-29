// Wording for confirmation dialogs, kept in one place so the team can edit it.
export const dialogs = {
  restoreOriginal: {
    title: "Go back to the FY26 rankings that came with the app?",
    body: "Imported files will be removed. Saved versions are kept.",
    confirm: "Restore",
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
