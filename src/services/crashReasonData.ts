// The bundled police-recorded crash reasons (see scripts/build-crash-reasons.cjs).
import type { ReasonData } from "../analysis/crashReasons";
import file from "../../assets/data/derived/crash-reasons.json";

export const crashReasonData: ReasonData = file as ReasonData;
