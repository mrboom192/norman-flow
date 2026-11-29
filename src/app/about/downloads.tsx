import * as WebBrowser from "expo-web-browser";
import { ExternalLink } from "lucide-react-native";
import { View } from "react-native";
import { rankingsName } from "../../analysis/prepared";
import { InfoPage, InfoSection, Paragraph } from "../../components/InfoPage";
import { OpenFileButton } from "../../components/OpenFileButton";
import { Button, T } from "../../components/ui";
import { colabLink } from "../../config/insightPages";
import {
  bundledDataFile,
  cityCountFiles,
  colabGuide,
  excelTool,
  finalSegmentsKmz,
  yearlyRankingsCsv,
} from "../../services/bundledFiles";
import { fonts, useTheme } from "../../theme";

/** Every file behind the analysis, in one place. */
export default function Downloads() {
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

      <InfoSection title="Our results and tools">
        {rankings ? (
          <Item
            name="Rankings (norman_flow_rankings.csv)"
            about="Every ranked segment with its traffic, capacity, V/C, collisions and ward ranks. Opens in Excel or Google Sheets."
          >
            <OpenFileButton file={rankings} label="Download rankings CSV" />
          </Item>
        ) : (
          <Paragraph>The rankings file isn’t included in this build.</Paragraph>
        )}
        <Item
          name="Final_Segments.kmz"
          about="All 383 segments and the 8 council wards, for Google Earth or Google My Maps."
        >
          <OpenFileButton file={finalSegmentsKmz} />
        </Item>
        <Item
          name="yearly_rankings.csv"
          about="Each count year (FY19 to FY26) ranked on its own, with that year’s count and crashes. Shown on Year by year."
        >
          <OpenFileButton file={yearlyRankingsCsv} />
        </Item>
        <Item
          name="Norman Flow Excel tool"
          about="The macro-enabled workbook that reruns the rankings with new data and creates the results file the app imports. Use Excel on a computer and choose Enable Content."
        >
          <OpenFileButton file={excelTool} />
        </Item>
        <Item name={colabLink.name} about={colabLink.about}>
          <Button
            outline
            icon={ExternalLink}
            label="Open Google Colab"
            onPress={() => WebBrowser.openBrowserAsync(colabLink.url)}
          />
        </Item>
        <Item
          name="Step-by-step guide"
          about="How to remake every file from the City’s originals: the Colab code to paste and the few manual steps (Street View, My Maps, Excel buttons, Power BI)."
        >
          <OpenFileButton file={colabGuide} />
        </Item>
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
