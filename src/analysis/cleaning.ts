// What an import cleans, and the admin's choice for each change: Accept (the
// default, the team's rules) or Keep original. Built from the same matching
// that re-ranks (rawUpdate.ts), so the list, the preview numbers and the
// rankings always agree. Choices only affect that import: the file itself is
// never changed. Pure TypeScript.

export type CleanKind =
  // Crash reports
  | "duplicateCrash"
  | "alreadyLoaded"
  | "parkingLot"
  | "noNumber"
  | "crashStreetName"
  | "noLocation"
  | "outsideNorman"
  | "notNearRoad"
  // Traffic counts
  | "countStreetName"
  | "oneDirection"
  | "blankCount"
  | "lowerCount"
  | "collector"
  | "highway9"
  | "countNotMatched"
  | "noRoad";

type KindInfo = {
  /** "12 duplicate crashes removed" */
  summary: (n: string, count: number) => string;
  /** What the app did, in a word or two ("Removed"). */
  did: string;
  /** Why, when a row has no reason of its own. */
  why: string;
  /** Choosable: what keeping the original means (shown next to the button). */
  keepNote?: string;
  /** Not choosable: what shows instead of the buttons ("Can't be placed – no location"). */
  fixed?: string;
};

const s = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** Every kind of change, in the order they're shown. */
export const cleanKinds: Record<CleanKind, KindInfo> = {
  duplicateCrash: {
    summary: (n, k) => `${n} duplicate ${s(k, "crash", "crashes")} removed`,
    did: "Removed",
    why: "The same crash is in the file more than once (same year, accident number, date and time). One record was kept.",
    keepNote: "Keeping it counts this crash twice.",
  },
  alreadyLoaded: {
    summary: (n, k) => `${n} ${s(k, "crash", "crashes")} already loaded skipped`,
    did: "Skipped",
    why: "This accident number is already in the data.",
    keepNote: "Keeping it counts this crash twice.",
  },
  parkingLot: {
    summary: (n, k) => `${n} parking-lot ${s(k, "crash", "crashes")} left out`,
    did: "Left out",
    why: "Crashes on private property (parking lots) are left out (City rule).",
    keepNote: "Keeping it means the app tries to place it on the nearest road.",
  },
  noNumber: {
    summary: (n, k) => `${n} ${s(k, "crash", "crashes")} with no accident number left out`,
    did: "Left out",
    why: "Without an accident number the crash can’t be checked for duplicates.",
    keepNote: "Keeping it places the crash, but it can’t be checked for duplicates.",
  },
  crashStreetName: {
    summary: (n, k) => `${n} street ${s(k, "name", "names")} standardized`,
    did: "Standardized",
    why: "The street name was written differently from the City’s road name, so the app matched it to the City’s spelling.",
    keepNote: "Keeping the name as written means it only matches a road spelled exactly the same, so the crash may not be placed.",
  },
  noLocation: {
    summary: (n, k) => `${n} ${s(k, "crash", "crashes")} with no usable location`,
    did: "Not placed",
    why: "No usable latitude and longitude, and the street and cross street couldn’t be found.",
    fixed: "Can’t be placed – no location",
  },
  outsideNorman: {
    summary: (n, k) => `${n} ${s(k, "crash", "crashes")} outside Norman`,
    did: "Not placed",
    why: "The location is outside Norman, so it isn’t near any study road.",
    fixed: "Can’t be placed – outside Norman",
  },
  notNearRoad: {
    summary: (n, k) => `${n} ${s(k, "crash", "crashes")} not near a study road`,
    did: "Not placed",
    why: "More than 150 m (about 490 ft) from a study road of the same street name, or the street isn’t a study road.",
    fixed: "Can’t be placed – not near a study road",
  },
  countStreetName: {
    summary: (n, k) => `${n} street ${s(k, "name", "names")} standardized`,
    did: "Standardized",
    why: "The road name was written differently from the City’s road name, so the app matched it to the City’s spelling.",
    keepNote: "Keeping the name as written means it only matches a road spelled exactly the same, so the count may not be used.",
  },
  oneDirection: {
    summary: (n, k) => `${n} one-direction ${s(k, "count", "counts")} left out`,
    did: "Left out",
    why: "A two-way road with only one direction counted isn’t used (team rule).",
    keepNote: "Keeping it uses one direction as the whole day’s traffic, which is about half the real number.",
  },
  blankCount: {
    summary: (n, k) => `${n} blank ${s(k, "count", "counts")} flagged`,
    did: "Flagged",
    why: "The count cell has no usable number (blank or a typo).",
    fixed: "Can’t be used – no number",
  },
  lowerCount: {
    summary: (n, k) => `${n} lower ${s(k, "count", "counts")} not used`,
    did: "Not used",
    why: "Another row counted the same segment higher, and the highest count is used (City rule).",
    fixed: "Can’t change – the highest count is used (City rule)",
  },
  collector: {
    summary: (n, k) => `${n} ${s(k, "count", "counts")} on collector roads left out`,
    did: "Left out",
    why: "Collector roads aren’t ranked (City rule).",
    fixed: "Can’t change – City rule",
  },
  highway9: {
    summary: (n, k) => `${n} State Highway 9 ${s(k, "count", "counts")} left out`,
    did: "Left out",
    why: "State Highway 9 isn’t one of the City’s study roads.",
    fixed: "Can’t change – not a City study road",
  },
  countNotMatched: {
    summary: (n, k) => `${n} ${s(k, "count", "counts")} not matched to a segment`,
    did: "Not used",
    why: "No study road of the same name within 150 m (about 490 ft).",
    fixed: "Can’t be matched – no study road nearby",
  },
  noRoad: {
    summary: (n, k) => `${n} ${s(k, "count", "counts")} with no road name`,
    did: "Not used",
    why: "The road cell is empty.",
    fixed: "Can’t be used – no road name",
  },
};
const kindOrder = Object.keys(cleanKinds) as CleanKind[];

export type CleanChange = {
  /** "<kind>:<row>", unique within a file. */
  id: string;
  kind: CleanKind;
  /** The row in the admin's file (the header row counts). */
  row: number;
  /** "Accident #2023-01558" or "Loc ID 4521 · Lindsey St". */
  record: string;
  /** The original value ("W LINDSEY ST", or the whole record). */
  original: string;
  /** What the app did ("Removed", "Standardized to Lindsey St"). */
  did: string;
  /** Why ("Duplicate of row 1,198 (same year, accident number, date and time)"). */
  why: string;
};

export const canChoose = (kind: CleanKind) => !!cleanKinds[kind].keepNote;

export function change(kind: CleanKind, row: number, record: string, original: string, did?: string, why?: string): CleanChange {
  return {
    id: `${kind}:${row}`,
    kind,
    row,
    record,
    original,
    did: did ?? cleanKinds[kind].did,
    why: why ?? cleanKinds[kind].why,
  };
}

/** Changes in the order shown: by kind, then by row. */
export const sortChanges = (list: CleanChange[]) =>
  [...list].sort((a, b) => kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind) || a.row - b.row);

// ---- Choices ----------------------------------------------------------------
/**
 * Accept is the default. `kinds` keeps the original for a whole kind;
 * `rows` overrides one change ("keep" or "accept"), by change id.
 */
export type CleanChoices = {
  kinds?: Partial<Record<CleanKind, "keep">>;
  rows?: Record<string, "keep" | "accept">;
};
export const acceptAll: CleanChoices = {};

/** Whether the original is kept for this change (only choosable kinds). */
export function keeps(choices: CleanChoices | undefined, kind: CleanKind, row: number) {
  if (!canChoose(kind) || !choices) return false;
  const r = choices.rows?.[`${kind}:${row}`];
  if (r) return r === "keep";
  return choices.kinds?.[kind] === "keep";
}

/** A keep test for the matching code, or undefined when everything is accepted. */
export function keeper(choices: CleanChoices | undefined) {
  if (!choices) return undefined;
  const any =
    Object.values(choices.kinds ?? {}).some((v) => v === "keep") ||
    Object.values(choices.rows ?? {}).some((v) => v === "keep");
  return any ? (kind: CleanKind, row: number) => keeps(choices, kind, row) : undefined;
}

/** Accept or keep a whole kind (clears that kind's row choices). */
export function chooseKind(choices: CleanChoices, kind: CleanKind, keep: boolean): CleanChoices {
  const kinds = { ...choices.kinds };
  if (keep) kinds[kind] = "keep";
  else delete kinds[kind];
  const rows = Object.fromEntries(
    Object.entries(choices.rows ?? {}).filter(([id]) => !id.startsWith(`${kind}:`)),
  );
  return { kinds, rows };
}

/** Accept or keep one change. */
export function chooseRow(choices: CleanChoices, c: CleanChange, keep: boolean): CleanChoices {
  const kindKeep = choices.kinds?.[c.kind] === "keep";
  const rows = { ...choices.rows };
  if (keep === kindKeep) delete rows[c.id];
  else rows[c.id] = keep ? "keep" : "accept";
  return { kinds: { ...choices.kinds }, rows };
}

/** Keep the original for every choosable change. */
export function keepAllOriginal(changes: CleanChange[]): CleanChoices {
  return {
    kinds: Object.fromEntries(
      [...new Set(changes.map((c) => c.kind))].filter(canChoose).map((k) => [k, "keep"]),
    ),
    rows: {},
  };
}

export type ChoiceWord = "Accepted" | "Kept original" | "Can’t be changed";
export const choiceOf = (choices: CleanChoices | undefined, c: CleanChange): ChoiceWord =>
  !canChoose(c.kind) ? "Can’t be changed" : keeps(choices, c.kind, c.row) ? "Kept original" : "Accepted";

// ---- Summary ----------------------------------------------------------------
const n = (x: number) => x.toLocaleString("en-US");

export type KindGroup = {
  kind: CleanKind;
  /** "12 duplicate crashes removed" */
  line: string;
  changes: CleanChange[];
  choosable: boolean;
  kept: number;
};
export function groupChanges(changes: CleanChange[], choices?: CleanChoices): KindGroup[] {
  return kindOrder
    .map((kind) => {
      const list = changes.filter((c) => c.kind === kind);
      return {
        kind,
        line: cleanKinds[kind].summary(n(list.length), list.length),
        changes: list,
        choosable: canChoose(kind),
        kept: list.filter((c) => keeps(choices, kind, c.row)).length,
      };
    })
    .filter((g) => g.changes.length);
}

/** "Row 1,204 · Accident #2023-01558 · Duplicate of row 1,198 (…) · Removed". */
export const changeLine = (c: CleanChange) =>
  [`Row ${n(c.row)}`, c.record, c.why, c.did].filter(Boolean).join(" · ");

/** Every word of the search in the change's text (case ignored). */
export function matchesSearch(c: CleanChange, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = `row ${c.row} ${n(c.row)} ${c.record} ${c.original} ${c.did} ${c.why}`.toLowerCase();
  return words.every((w) => text.includes(w));
}

// ---- What's saved with the import (report, saved versions, exports) ---------
export type CleaningRecord = {
  kinds: {
    kind: CleanKind;
    /** "12 duplicate crashes removed" */
    line: string;
    total: number;
    choosable: boolean;
    /** Rows where the original was kept (the rest were accepted). */
    keptRows: number[];
  }[];
};
export function cleaningRecord(changes: CleanChange[], choices?: CleanChoices): CleaningRecord {
  return {
    kinds: groupChanges(changes, choices).map((g) => ({
      kind: g.kind,
      line: g.line,
      total: g.changes.length,
      choosable: g.choosable,
      keptRows: g.changes.filter((c) => keeps(choices, g.kind, c.row)).map((c) => c.row),
    })),
  };
}

/** "Accepted all 12" / "Kept original for 3 of 12 (rows 4, 9, 30)" / "Can’t be changed". */
export function recordChoiceText(k: CleaningRecord["kinds"][number]) {
  if (!k.choosable) return "Can’t be changed";
  if (!k.keptRows.length) return k.total === 1 ? "Accepted" : `Accepted all ${n(k.total)}`;
  if (k.keptRows.length === k.total) return k.total === 1 ? "Kept original" : `Kept original for all ${n(k.total)}`;
  const rows = k.keptRows.slice(0, 20).map(n).join(", ");
  return `Kept original for ${n(k.keptRows.length)} of ${n(k.total)} (${s(k.keptRows.length, "row", "rows")} ${rows}${k.keptRows.length > 20 ? ", …" : ""})`;
}

/** One line per kind for exports: "12 duplicate crashes removed: Accepted all 12". */
export const recordLines = (r: CleaningRecord | undefined) =>
  (r?.kinds ?? []).map((k) => `${k.line}: ${recordChoiceText(k)}`);

/** Whether any original was kept. */
export const anyKept = (r: CleaningRecord | undefined) => !!r?.kinds.some((k) => k.keptRows.length);

// ---- Download ----------------------------------------------------------------
const csvCell = (v: string | number) => {
  const t = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t) ? `'${t}` : t;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const cleaningCsvHeader = [
  "File",
  "Row in your file",
  "Kind of change",
  "Record",
  "Original value",
  "What the app did",
  "Why",
  "Your choice",
];
/** Every change in every file, one line each, with the choice made. */
export function cleaningCsv(files: { fileName: string; changes: CleanChange[]; choices?: CleanChoices }[]) {
  const lines = [cleaningCsvHeader.map(csvCell).join(",")];
  for (const f of files)
    for (const c of sortChanges(f.changes)) {
      const kindName = cleanKinds[c.kind].summary("", 2).trim();
      lines.push(
        [f.fileName, c.row, kindName, c.record, c.original, c.did, c.why, choiceOf(f.choices, c)]
          .map(csvCell)
          .join(","),
      );
    }
  return `﻿${lines.join("\r\n")}\r\n`;
}
