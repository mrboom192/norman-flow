import * as WebBrowser from "expo-web-browser";
import { Check, ExternalLink } from "lucide-react-native";
import { Platform, View } from "react-native";
import { colab } from "../config/insightPages";
import {
  cityCountFiles,
  colabGuide,
  colabNotebook,
  finalSegmentsKmz,
} from "../services/bundledFiles";
import { fonts, useTheme } from "../theme";
import { OpenFileButton } from "./OpenFileButton";
import { Button, T } from "./ui";
import { WalkthroughVideo } from "./WalkthroughVideo";

/** Opens the Colab notebook: a new browser tab on the web, the in-app browser on phones. */
function openNotebook() {
  if (Platform.OS === "web")
    window.open(colab.notebookUrl, "_blank", "noopener,noreferrer");
  else WebBrowser.openBrowserAsync(colab.notebookUrl);
}

/**
 * The Google Colab tool: walkthrough video, what you'll need, open the
 * notebook in Colab, download it, and the step-by-step guide. Shown on
 * Downloads and on Menu → About this analysis → Google Colab tool.
 */
export function ColabSection() {
  const c = useTheme();
  return (
    <View style={{ gap: 18 }}>
      <WalkthroughVideo
        source={require("../../assets/videos/colab-walkthrough.mp4")}
        poster={require("../../assets/images/colab-walkthrough-poster.jpg")}
        title={colab.video.title}
        length={colab.video.length}
        spokenLength={colab.video.spokenLength}
        aspectRatio={1281 / 604}
      />

      <View
        style={{
          gap: 10,
          padding: 16,
          borderRadius: 20,
          backgroundColor: c.dataSurface,
        }}
      >
        <T size={15} style={{ fontFamily: fonts.bold }}>
          What you’ll need
        </T>
        <Need text="The 5 ACOG traffic count files (FY19, FY21, FY23, FY25, FY26)" />
        <Need text="The City’s crash file (Norman_Traffic_Combined.xlsx). It comes from the City and isn’t included in the app." />
        <Need text="Final_Segments.kmz, the segment map" />
        <T muted size={12}>
          Download the files that are in the app:
        </T>
        {cityCountFiles.map((file) => (
          <OpenFileButton key={file.name} file={file} />
        ))}
        <OpenFileButton file={finalSegmentsKmz} />
      </View>

      <View style={{ gap: 6 }}>
        <Button
          icon={ExternalLink}
          label="Open the tool in Google Colab"
          onPress={openNotebook}
        />
        <T muted size={12}>
          {colab.openNote}
        </T>
      </View>

      <View style={{ gap: 6 }}>
        <OpenFileButton file={colabNotebook} />
        <T muted size={12}>
          {colab.downloadNote}
        </T>
      </View>

      <View style={{ gap: 6 }}>
        <OpenFileButton file={colabGuide} />
        <T muted size={12}>
          How to remake every file from the City’s originals, with the few
          manual steps Colab can’t do.
        </T>
      </View>
    </View>
  );
}

function Need({ text }: { text: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Check size={16} color={c.primaryText} style={{ marginTop: 2 }} />
      <T size={13} style={{ flex: 1, lineHeight: 19 }}>
        {text}
      </T>
    </View>
  );
}
