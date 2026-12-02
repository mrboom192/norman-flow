import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SafeTopBand } from "../components/SafeTopBand";
import { pageColorTop } from "../services/webApp";
import { router } from "expo-router";
import { Compass, Map, Presentation, ShieldCheck, X } from "lucide-react-native";
import {
  Button,
  boxRadius,
  FullSection,
  IconButton,
  IconTile,
  Logo,
  Row,
  Screen,
  T,
} from "../components/ui";
import { Sheet } from "../components/Sheet";
import { useDesktopLayout } from "../components/desktopLayout";
import {
  detailedTourIntro,
  type TourMode,
  tourStepsFor,
} from "../config/tours";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useFlow, useTourAccess } from "../store/useFlow";
import { useTheme } from "../theme";

/** The pink-lavender background from the app icon, behind the pegasus. */
const pinkLavender = require("../../assets/images/bg-pink-lavender.jpg");

export default function Welcome() {
  const c = useTheme();
  const desktop = useDesktopLayout();
  const access = useTourAccess();
  const [sheet, setSheet] = useState<"skip" | null>(null);
  const skipPending = useRef(false);
  const [intro, setIntro] = useState(false);
  // No navy at the top here: the page color runs up behind the status bar.
  useEffect(() => pageColorTop(c.background), [c.background]);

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
      <Screen style={{ padding: 24, paddingTop: 0, gap: 24 }}>
        {/* Room for the status bar, in the page color (no navy band). */}
        <View>
          <SafeTopBand color={c.background} />
          {/* 32 (48 on desktop) above the close button, less the gap. */}
          <View style={{ height: desktop ? 24 : 8 }} />
        </View>
        {/* Close (top right): for someone who opened this by accident. It
            asks the same "Skip the tour?" question as Skip for now. */}
        <View style={{ alignItems: "flex-end", marginBottom: -12 }}>
          <IconButton icon={X} label="Close" onPress={() => setSheet("skip")} />
        </View>
        {/* The Norman Flow pegasus on the app icon's pink-lavender
            background, in a rounded card the same size as before (400 × 190
            proportions, up to 480 wide). */}
        <View
          testID="welcome-card"
          accessibilityRole="image"
          accessibilityLabel="The Norman Flow pegasus"
          style={{
            width: "100%",
            maxWidth: 480,
            aspectRatio: 400 / 190,
            alignSelf: "center",
            borderRadius: boxRadius,
            overflow: "hidden",
            backgroundColor: "#D0A2DC",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Image
            source={pinkLavender}
            resizeMode="cover"
            style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]}
          />
          <Logo size={desktop ? 150 : 120} />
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
          {/* Each tour is a full-width white section. */}
          <View style={{ gap: 16 }}>
            {(
              [
                {
                  mode: "presentation",
                  label: "Presentation tour",
                  description:
                    "Follows our presentation with one road and one ward: Home, the map, Rankings, a road’s page, scores, the chatbot, search, downloads, updating the data, settings and feedback.",
                  icon: Presentation,
                },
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
                // City admins only: their Inbox and their own watch line.
                ...(access.admin
                  ? [
                      {
                        mode: "admin" as const,
                        label: "Admin tour",
                        description:
                          "For City admins: the feedback Inbox and your own watch line.",
                        icon: ShieldCheck,
                      },
                    ]
                  : []),
              ] satisfies {
                mode: TourMode;
                label: string;
                description: string;
                icon: typeof Compass;
              }[]
            ).map(({ mode, label, description, icon: Icon }) => (
              <FullSection key={mode}>
                <Row>
                  <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                    <IconTile icon={Icon} size={34} />
                    <T heading size={19}>
                      {label}
                    </T>
                  </Row>
                  <T muted size={12}>
                    {tourStepsFor(mode, access).length} stops
                  </T>
                </Row>
                <T muted size={14} style={{ lineHeight: 22 }}>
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
              </FullSection>
            ))}
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <Button
            label="Skip for now"
            outline
            onPress={() => setSheet("skip")}
            style={{ borderWidth: 0 }}
          />
          <T muted size={12} style={{ textAlign: "center" }}>
            Start any tour later from Home’s help button or the Tours tile in
            Menu.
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
        title="Skip the tour?"
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        onDismiss={() => {
          if (!skipPending.current) return;
          skipPending.current = false;
          finish();
        }}
      >
        <T muted>You can take any tour later from Home or Menu.</T>
        <Button
          label="Go to Home"
          onPress={() => {
            skipPending.current = true;
            setSheet(null);
          }}
        />
        <Button outline label="Choose a tour" onPress={() => setSheet(null)} />
      </Sheet>
    </SafeAreaView>
  );
}
