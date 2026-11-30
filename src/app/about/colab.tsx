import { TourSpot } from "../../components/TourSpot";
import { ColabSection } from "../../components/ColabSection";
import { InfoPage } from "../../components/InfoPage";
import { colab } from "../../config/insightPages";

/** Google Colab on its own page (Menu → Update data). */
export default function ColabTool() {
  return (
    <InfoPage title={colab.title}>
      <TourSpot id="colab-steps">
        <ColabSection />
      </TourSpot>
    </InfoPage>
  );
}
