import { ShieldCheck, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";
import { useFlow } from "../store/useFlow";
import { rankingYearsLabel } from "../services/dataset";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

export const ourResultsTitle = `Current rankings · ${rankingYearsLabel([])}`;

/** The same note on the import screen, where "below" would be wrong. */
export const importNote =
  "When new traffic counts or crash reports come in, open the Norman Flow Excel tool and click Update Rankings. Then bring the new results into the app here. (The Colab notebook does the same thing and is the backup.)";

export const officialNote =
  "When new traffic counts or crash reports come in, open the Norman Flow Excel tool and click Update Rankings. Then tap Add new data & re-rank below to bring the new results into the app. (The Colab notebook does the same thing and is the backup.)";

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
    .find((f) => f.source !== "base" && f.data.summaries);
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
      : ourResultsTitle,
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
