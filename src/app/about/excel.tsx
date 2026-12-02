import { TourSpot } from "../../components/TourSpot";
import { View } from "react-native";
import { ExcelToolSection } from "../../components/ExcelToolSection";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { T } from "../../components/ui";
import { excelToolSheets, excelToolSteps } from "../../config/excelTool";
import { fonts } from "../../theme";
import { AdminOnly } from "../../components/AdminOnly";

/** The Excel tool on its own page (Menu → Update data). */
// City admins only: everyone else sees a short note (src/components/AdminOnly).
export default function ExcelTool() {
  return (
    <AdminOnly title="Excel tool">
      <ExcelToolPage />
    </AdminOnly>
  );
}

function ExcelToolPage() {
  return (
    <InfoPage
      title="Excel tool"
      intro="The team’s macro-enabled workbook reruns the rankings when new traffic counts or crash reports arrive."
    >
      <TourSpot id="excel-tool">
        <ExcelToolSection />
      </TourSpot>
      <InfoSection title="How to update the rankings">
        <Paragraph>
          {excelToolSteps.map((step, i) => `${i + 1}. ${step}`).join("\n")}
        </Paragraph>
      </InfoSection>
      <InfoSection
        title="What’s in the workbook"
        note="Raw data and helper sheets are hidden to keep things simple. To see them, right-click a sheet tab and choose Unhide."
      >
        {excelToolSheets.map((sheet) => (
          <View key={sheet.name} style={{ gap: 2 }}>
            <T size={14} style={{ fontFamily: fonts.bold }}>
              {sheet.name}
            </T>
            <T muted size={13} style={{ lineHeight: 19 }}>
              {sheet.about}
            </T>
          </View>
        ))}
      </InfoSection>
    </InfoPage>
  );
}
