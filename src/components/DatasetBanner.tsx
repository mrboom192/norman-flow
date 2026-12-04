import {
  Bookmark,
  FlaskConical,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react-native";
import { Pressable, View, type ViewStyle } from "react-native";
import { officialPresetId } from "../analysis/capacity";
import { describeDataset } from "../services/dataset";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { useRestoreOriginal } from "./ResetActions";
import { T } from "./ui";
import { WhatIfBanners } from "./CapacityTools";

/**
 * Says which rankings are on screen (official, imported or unofficial) and
 * flags a what-if capacity preset, each with a one-tap way back to official.
 */
export function DatasetBanner({ style }: { style?: ViewStyle }) {
  const results = useFlow((s) => s.results),
    files = useFlow((s) => s.files),
    settings = useFlow((s) => s.settings),
    restore = useRestoreOriginal(),
    applyPreset = useFlow((s) => s.applyPreset),
    loaded = useFlow((s) =>
      [...s.savedVersions, ...s.cloudVersions].find(
        (v) => v.id === s.activeVersionId,
      ),
    );
  const dataset = describeDataset(results, files, settings);
  if (dataset.kind === "none") return null;
  const official = dataset.kind === "official";
  // A loaded saved version is named instead of the data description.
  if (loaded)
    return (
      <View style={[{ gap: 6 }, style]}>
        {restore.dialog}
        <WhatIfBanners />
        {dataset.whatIf && (
          <BannerLine
            icon={FlaskConical}
            text={dataset.whatIf}
            action="Back to our rankings"
            onAction={() => applyPreset(officialPresetId)}
            tone="warn"
          />
        )}
        <BannerLine
          icon={Bookmark}
          text={`Viewing: ${loaded.name}`}
          action="Show official"
          onAction={restore.ask}
          tone="plain"
        />
      </View>
    );
  return (
    <View style={[{ gap: 6 }, style]}>
      {restore.dialog}
      {/* LOS C and a custom Combined weighting, each with a way back. */}
      <WhatIfBanners />
      {dataset.whatIf && (
        <BannerLine
          icon={FlaskConical}
          text={dataset.whatIf}
          action="Back to our rankings"
          onAction={() => applyPreset(officialPresetId)}
          tone="warn"
        />
      )}
      {/* With a what-if preset on official data, the what-if line says it all. */}
      {!(dataset.whatIf && official) && (
        <BannerLine
          icon={official ? ShieldCheck : TriangleAlert}
          text={dataset.viewing}
          action={official ? undefined : "Use base data only"}
          onAction={restore.ask}
          tone={official ? "plain" : "warn"}
        />
      )}
    </View>
  );
}

export function BannerLine({
  icon: Icon,
  text,
  action,
  onAction,
  tone,
}: {
  icon: typeof ShieldCheck;
  text: string;
  action?: string;
  onAction: () => void;
  tone: "plain" | "warn";
}) {
  const c = useTheme();
  const ink = tone === "warn" ? c.primaryDeep : c.muted;
  return (
    <View
      accessibilityRole="summary"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 12,
        paddingRight: action ? 4 : 12,
        minHeight: 36,
        borderRadius: 14,
        backgroundColor: tone === "warn" ? c.chipTint : c.surface,
        borderWidth: 1,
        borderColor: tone === "warn" ? c.border : c.divider,
      }}
    >
      <Icon size={15} color={ink} />
      <T size={12} style={{ flex: 1, color: ink, paddingVertical: 6 }}>
        {text}
      </T>
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: 10,
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <T size={12} style={{ fontFamily: fonts.bold, color: c.ink }}>
            {action}
          </T>
        </Pressable>
      )}
    </View>
  );
}
