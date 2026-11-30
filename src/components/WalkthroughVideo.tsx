import { useVideoPlayer, VideoView } from "expo-video";
import { Play } from "lucide-react-native";
import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { excelWalkthrough, teamWalkthrough } from "../config/videos";
import { colors, fonts, useTheme } from "../theme";
import { T } from "./ui";

/**
 * A bundled video that never autoplays: its first frame shows with a play
 * button until tapped, then the player (with the system's own controls and
 * fullscreen) takes over. expo-video has no poster prop, so the poster is an
 * image drawn over the player before playback.
 */
export function WalkthroughVideo({
  source,
  poster,
  title,
  length,
  spokenLength,
  aspectRatio,
}: {
  source: number;
  poster: number;
  title: string;
  /** e.g. "2:43" */
  length: string;
  /** e.g. "2 minutes 43 seconds", for screen readers */
  spokenLength: string;
  aspectRatio: number;
}) {
  const c = useTheme();
  const [started, setStarted] = useState(false);
  // No setup callback: the player loads the video but doesn't play it.
  const player = useVideoPlayer(source);
  const start = () => {
    setStarted(true);
    player.play();
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <T size={15} style={{ flex: 1, fontFamily: fonts.bold }}>
          {title}
        </T>
        <T muted size={12}>
          {length}
        </T>
      </View>
      <View
        style={{
          width: "100%",
          aspectRatio,
          borderRadius: 16,
          overflow: "hidden",
          backgroundColor: colors.ink,
        }}
      >
        <VideoView
          player={player}
          nativeControls={started}
          fullscreenOptions={{ enable: true }}
          contentFit="contain"
          style={{ width: "100%", height: "100%" }}
        />
        {!started && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Play video: ${title}, ${spokenLength}`}
            onPress={start}
            style={({ pressed }) => ({
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Image
              source={poster}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              style={{
                position: "absolute",
                width: "100%",
                height: "100%",
              }}
            />
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.primary,
                boxShadow: "0px 4px 16px rgba(0, 0, 0, 0.35)",
              }}
            >
              <Play
                size={28}
                color={c.onPrimary}
                fill={c.onPrimary}
                style={{ marginLeft: 4 }}
              />
            </View>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** The Excel walkthrough, in the Excel tool section. */
export function ExcelWalkthrough() {
  return (
    <WalkthroughVideo
      source={require("../../assets/videos/excel-walkthrough.mp4")}
      poster={require("../../assets/images/excel-walkthrough-poster.jpg")}
      {...excelWalkthrough}
    />
  );
}

/** The team walkthrough, once its file is added (src/config/videos.ts). */
export function TeamWalkthrough() {
  if (!teamWalkthrough) return null;
  return <WalkthroughVideo {...teamWalkthrough} />;
}
