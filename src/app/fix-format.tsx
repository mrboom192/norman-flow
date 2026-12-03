// Menu → Update data → Fix file format (City admins only). Rearranges a
// count or crash file into the accepted layout without changing its data;
// see src/components/FixFormatTool.tsx and src/services/formatFix.ts.
import { TourSpot } from "../components/TourSpot";
import { router } from "expo-router";
import { AdminOnly } from "../components/AdminOnly";
import { FixFormatTool } from "../components/FixFormatTool";
import { InfoPage } from "../components/InfoPage";
import { displayRoad } from "../analysis/roads";
import { setPendingImport } from "../services/pendingImport";
import { combine, useFlow } from "../store/useFlow";

/** The City's street list: study roads and every street on the police crash reports. */
export function cityStreets() {
  const inputs = combine(useFlow.getState().files);
  const names = new Set<string>();
  for (const s of inputs.segments) names.add(displayRoad(s.road));
  for (const p of inputs.crashPoints ?? [])
    for (const n of [p.street, p.crossStreet]) if (n) names.add(n);
  for (const s of inputs.segments)
    for (const n of [s.from, s.to]) if (n) names.add(n);
  return [...names];
}

export default function FixFormatPage() {
  return (
    <AdminOnly title="Fix file format">
      <InfoPage
        title="Fix file format"
        intro="For a correct count or crash file whose columns are in a different order, named differently, on another sheet or saved as CSV."
      >
        <TourSpot id="fix-format-tool">
          <FixFormatTool
            streets={cityStreets}
            onUse={(file) => {
              setPendingImport(file);
              router.push("/import");
            }}
          />
        </TourSpot>
      </InfoPage>
    </AdminOnly>
  );
}
