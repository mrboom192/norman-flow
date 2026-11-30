import { ExcelToolSection } from "../../components/ExcelToolSection";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";

/** The Excel tool on its own page (Menu → About this analysis). */
export default function ExcelTool() {
  return (
    <InfoPage
      title="Excel tool"
      intro="The team’s macro-enabled workbook reruns the rankings when new traffic counts or crash records arrive."
    >
      <ExcelToolSection />
      <InfoSection title="How to use it">
        <Paragraph>
          1. Open the workbook in Excel on a computer and choose Enable Content.
          {"\n"}2. Click Import to bring in new data, then Update Rankings.
          {"\n"}3. Save the workbook.
          {"\n"}4. In Norman Flow, choose Add new data & re-rank and pick the
          saved workbook.
        </Paragraph>
      </InfoSection>
    </InfoPage>
  );
}
