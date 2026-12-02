import { ShieldCheck, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";
import { isPersonalUpload, useFlow } from "../store/useFlow";
import { currentDataLabel, rankingYearsLabel } from "../services/dataset";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

export const ourResultsTitle = `Current rankings · ${rankingYearsLabel([])}`;

/** The same note on the import screen, where "below" would be wrong. */
export const importNote =
  "When a new year of traffic counts or crash reports comes in, add the files here. The app re-ranks every ward for you.";

export const officialNote =
  "When a new year of traffic counts or crash reports comes in, tap Add new data & re-rank below and add the files. The app re-ranks every ward for you.";

/** Names the loaded dataset: the bundled official results, an imported results file, or an in-app calculation. */
export function useDatasetLabel() {
  const results = useFlow((s) => s.results),
    files = useFlow((s) => s.files),
    loaded = useFlow((s) =>
      [...s.savedVersions, ...s.cloudVersions].find(
        (v) => v.id === s.activeVersionId,
      ),
    );
  const imported = [...files]
    .reverse()
    .filter(isPersonalUpload)
    .find((f) => f.data.summaries);
  if (!results) return { official: false, label: "No results loaded yet" };
  if (loaded)
    return {
      official: Boolean(results.official),
      label: `Saved version: ${loaded.name}`,
    };
  if (!results.official)
    return {
      official: false,
      label: "Results calculated in the app",
    };
  return {
    official: true,
    label: imported
      ? `Results imported from ${imported.name}`
      : `Current rankings · ${currentDataLabel(files)}`,
  };
}

export function OfficialNote({
  title,
  body = officialNote,
  flat = false,
}: {
  title?: string;
  body?: string;
  /** Inside a white list: no box of its own, just padding and a divider. */
  flat?: boolean;
}) {
  const c = useTheme(),
    { official, label } = useDatasetLabel();
  const Icon = official ? ShieldCheck : TriangleAlert;
  return (
    <View
      style={
        flat
          ? {
              gap: 6,
              paddingVertical: 12,
              borderTopWidth: 1,
              borderColor: c.divider,
            }
          : {
              gap: 6,
              padding: 14,
              borderRadius: 18,
              backgroundColor: c.dataSurface,
            }
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon size={18} color={c.ink} />
        <T size={13} style={{ flex: 1, fontFamily: fonts.bold }}>
          {title ?? label}
        </T>
      </View>
      <T muted size={12}>
        {body}
      </T>
    </View>
  );
}
