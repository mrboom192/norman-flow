// The bundled police-recorded crash details (see scripts/build-crash-details.cjs).
import type { DetailData } from "../analysis/crashPatterns";
import file from "../../assets/data/derived/crash-details.json";

export const crashDetailData: DetailData = file as DetailData;
