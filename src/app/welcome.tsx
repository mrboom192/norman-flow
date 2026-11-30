import { useRef, useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Compass, Map, Play, Presentation } from "lucide-react-native";
import { Button, Card, IconTile, Logo, Row, Screen, T } from "../components/ui";
import { WelcomeScene } from "../components/Illustrations";
import { Sheet } from "../components/Sheet";
import { useDesktopLayout } from "../components/desktopLayout";
import { detailedTourIntro, tourSteps, type TourMode } from "../config/tours";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";

export default function Welcome() {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const [sheet, setSheet] = useState<"skip" | "video" | null>(null);
  const skipPending = useRef(false);
  const [intro, setIntro] = useState(false);

  function finish(mode?: TourMode) {
    useFlow.getState().set({
      welcomeSeen: true,
      tour: mode ? { mode, step: 0 } : null,
    });
    router.dismissTo("/");
  }

  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <Screen
        topBand
        style={{ padding: 24, paddingTop: desktop ? 48 : 32, gap: 24 }}
      >
        {/* An illustrated Norman street with the Norman Flow pegasus. */}
        <View
          style={{
            borderRadius: 26,
            overflow: "hidden",
            boxShadow: c.cardShadow,
            backgroundColor: c.tileTint,
          }}
        >
          <WelcomeScene height={desktop ? 230 : 190} />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 18,
              left: 0,
              right: 0,
              alignItems: "center",
            }}
          >
            <Logo size={desktop ? 104 : 88} />
          </View>
        </View>
        <View style={{ alignItems: "center", gap: 10 }}>
          <T heading size={34} style={{ textAlign: "center" }}>
            Welcome to Norman Flow
          </T>
          <T
            muted
            size={15}
            style={{ textAlign: "center", maxWidth: 430, lineHeight: 22 }}
          >
            Explore how Norman’s road segments rank for traffic load and
            collisions, ward by ward.
          </T>
        </View>

        <View style={{ gap: 12 }}>
          <T heading size={22}>
            Choose a tour
          </T>
          <View
            style={{
              gap: 12,
              flexDirection: desktop ? "row" : "column",
              flexWrap: desktop ? "wrap" : undefined,
            }}
          >
            {(
              [
                {
                  mode: "short",
                  label: "Short tour",
                  description:
                    "Find a road, read its ranking, ask a question and see where to update the data.",
                  icon: Compass,
                },
                {
                  mode: "detailed",
                  label: "Detailed tour",
                  description:
                    "Every screen and control: Home, the map, rankings, road pages, crashes, the chatbot, resources, uploads, settings and your account.",
                  icon: Map,
                },
                {
                  mode: "presentation",
                  label: "Presentation tour",
                  description:
                    "Follows our presentation: why we’re here, the data, cleaning, segments, V/C, the rankings, findings, recommendations and tools.",
                  icon: Presentation,
                },
              ] as const
            ).map(({ mode, label, description, icon: Icon }) => (
              <Card
                key={mode}
                style={{
                  ...(desktop && { flex: 1 }),
                }}
              >
                <Row>
                  <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                    <IconTile icon={Icon} size={34} />
                    <T heading size={19}>
                      {label}
                    </T>
                  </Row>
                  <T muted size={12}>
                    {tourSteps[mode].length} stops
                  </T>
                </Row>
                <T
                  muted
                  size={14}
                  style={{ lineHeight: 20, ...(desktop && { flex: 1 }) }}
                >
                  {description}
                </T>
                <Button
                  label={`Start ${label.toLowerCase()}`}
                  outline={mode !== "detailed"}
                  // The detailed tour explains itself first (Start tour / Cancel).
                  onPress={() =>
                    mode === "detailed" ? setIntro(true) : finish(mode)
                  }
                />
              </Card>
            ))}
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <Button
            label="Video walkthrough"
            icon={Play}
            outline
            onPress={() => setSheet("video")}
          />
          <Button
            label="Skip for now"
            outline
            onPress={() => setSheet("skip")}
            style={{ borderWidth: 0 }}
          />
          <T muted size={12} style={{ textAlign: "center" }}>
            Start any tour later from Home’s help button or Menu’s Replay
            tutorial.
          </T>
        </View>
      </Screen>
      <ConfirmDialog
        visible={intro}
        title="Detailed tour"
        body={detailedTourIntro}
        onDismiss={() => setIntro(false)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setIntro(false) },
          {
            label: "Start tour",
            onPress: () => {
              setIntro(false);
              finish("detailed");
            },
          },
        ]}
      />
      <Sheet
        title={sheet === "video" ? "Video walkthrough" : "Skip the tour?"}
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        onDismiss={() => {
          if (!skipPending.current) return;
          skipPending.current = false;
          finish();
        }}
      >
        {sheet === "video" ? (
          <T muted>
            The video walkthrough is coming soon. All three guided tours are
            available now.
          </T>
        ) : (
          <>
            <T muted>You can take any tour later from Home or Menu.</T>
            <Button
              label="Go to Home"
              onPress={() => {
                skipPending.current = true;
                setSheet(null);
              }}
            />
          </>
        )}
        <Button outline label="Choose a tour" onPress={() => setSheet(null)} />
      </Sheet>
    </SafeAreaView>
  );
}
