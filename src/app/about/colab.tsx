import { ColabSection } from "../../components/ColabSection";
import { InfoPage } from "../../components/InfoPage";

/** The Google Colab tool on its own page (Menu → About this analysis). */
export default function ColabTool() {
  return (
    <InfoPage
      title="Google Colab tool"
      intro="Rebuild the rankings from the City’s raw files in a free Google Colab notebook. It gives the same results as the Excel tool."
    >
      <ColabSection />
    </InfoPage>
  );
}
