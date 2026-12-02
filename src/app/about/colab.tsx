import { TourSpot } from "../../components/TourSpot";
import { ColabSection } from "../../components/ColabSection";
import { InfoPage } from "../../components/InfoPage";
import { colab } from "../../config/insightPages";
import { AdminOnly } from "../../components/AdminOnly";

/** Google Colab on its own page (Menu → Update data). */
// City admins only: everyone else sees a short note (src/components/AdminOnly).
export default function ColabTool() {
  return (
    <AdminOnly title="Google Colab">
      <ColabToolPage />
    </AdminOnly>
  );
}

function ColabToolPage() {
  return (
    <InfoPage title={colab.title}>
      <TourSpot id="colab-steps">
        <ColabSection />
      </TourSpot>
    </InfoPage>
  );
}
