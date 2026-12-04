import { TourSpot } from "../../components/TourSpot";
import { View } from "react-native";
import { rankingsName } from "../../analysis/prepared";
import { colab } from "../../config/insightPages";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { ColabSection } from "../../components/ColabSection";
import { ExcelToolSection } from "../../components/ExcelToolSection";
import { OpenFileButton } from "../../components/OpenFileButton";
import { SourceLink } from "../../components/SourceLink";
import { cityLinks } from "../../config/cityLinks";
import { T } from "../../components/ui";
import {
  bundledDataFile,
  cityCountFiles,
  finalSegmentsKmz,
  yearlyRankingsCsv,
} from "../../services/bundledFiles";
import { fonts, useTheme } from "../../theme";
import { AdminOnly } from "../../components/AdminOnly";

/** Every file behind the analysis, in one place. */
// City admins only: everyone else sees a short note (src/components/AdminOnly).
export default function Downloads() {
  return (
    <AdminOnly title="Downloads">
      <DownloadsPage />
    </AdminOnly>
  );
}

function DownloadsPage() {
  const rankings = bundledDataFile(rankingsName);
  return (
    <InfoPage
      title="Downloads"
      intro="Every file behind Norman Flow: the City’s original counts, and our results and tools."
    >
      <InfoSection
        title="Original City data"
        note="The City’s ACOG traffic count files, exactly as received. Fiscal years run July 1 to June 30."
      >
        {cityCountFiles.map((file) => (
          <OpenFileButton key={file.name} file={file} />
        ))}
      </InfoSection>

      <InfoSection
        title="City map sources"
        note="The City layers our road segments and wards come from."
      >
        <Item
          name="City street centerlines with lanes"
          about="Street names, lanes and one-way streets. Used to cut the 383 segments."
        >
          <SourceLink url={cityLinks.centerlines} />
        </Item>
        <Item
          name="City Council ward boundaries"
          about="The 8 council wards. Used to put each segment in its ward or wards."
        >
          <SourceLink url={cityLinks.councilWards} />
        </Item>
      </InfoSection>

      <InfoSection title="Our results and tools">
        {/* The tour points at the first file (the whole list is too tall
            to show beside the tour card). */}
        <TourSpot id="downloads-tools">
          {rankings ? (
            <Item
              name="Rankings (norman_flow_rankings.csv)"
              about="Every ranked segment with its traffic, capacity, V/C, collisions and ward ranks. Opens in Excel or Google Sheets."
            >
              <OpenFileButton file={rankings} label="Download rankings CSV" />
            </Item>
          ) : (
            <Paragraph>
              The rankings file isn’t included in this build.
            </Paragraph>
          )}
        </TourSpot>
        <Item
          name="Final_Segments.kmz"
          about="All 383 segments and the 8 council wards, for Google Earth or Google My Maps."
        >
          <OpenFileButton file={finalSegmentsKmz} />
        </Item>
        <Item
          name="yearly_rankings.csv"
          about="Each count year (FY19, FY21, FY23, FY25, FY26) ranked on its own, with that year’s count and crashes. Shown on Year by year."
        >
          <OpenFileButton file={yearlyRankingsCsv} />
        </Item>
        <Item
          name="Norman Flow Excel tool"
          about="The team’s macro-enabled workbook: another way to rerun the rankings when new counts or crash reports arrive. Its Data Report sheet shows what the last update used and left out, and why; its File Format Guide sheet shows how new count and crash files should look. The app’s Add new data takes the City’s files directly."
        >
          <ExcelToolSection />
        </Item>
      </InfoSection>

      <InfoSection title={colab.title}>
        <ColabSection />
      </InfoSection>
    </InfoPage>
  );
}

function Item({
  name,
  about,
  children,
}: {
  name: string;
  about: string;
  children: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        gap: 10,
        padding: 16,
        borderRadius: 20,
        backgroundColor: c.dataSurface,
      }}
    >
      <View style={{ gap: 3 }}>
        <T size={15} style={{ fontFamily: fonts.bold }}>
          {name}
        </T>
        <T muted size={13}>
          {about}
        </T>
      </View>
      {children}
    </View>
  );
}
