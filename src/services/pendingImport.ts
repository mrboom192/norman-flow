// A fixed file handed from "Fix file format" to Add new data & re-rank
// ("Use this file to re-rank"): kept in memory only, taken once.
import type { Picked } from "./files";

let pending: Picked | null = null;
export const setPendingImport = (file: Picked) => {
  pending = file;
};
export const takePendingImport = () => {
  const file = pending;
  pending = null;
  return file;
};
