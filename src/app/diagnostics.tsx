import { displayRoad } from "../analysis/roads";
import { View } from "react-native";
import { useTourTarget } from "../components/tourTargets";
import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { InfoSection, NumberList } from "../components/InfoPage";
import { Card, Chip, IconButton, Row, Screen, T } from "../components/ui";
import { colabRun } from "../config/colabRun";
import { useFlow } from "../store/useFlow";
import { useTheme } from "../theme";
import { AdminOnly } from "../components/AdminOnly";
// City admins only: everyone else sees a short note (src/components/AdminOnly).
export default function Diagnostics() {
  return (
    <AdminOnly title="Analysis review">
      <DiagnosticsPage />
    </AdminOnly>
  );
}

function DiagnosticsPage() {
  const c = useTheme(),
    result = useFlow((s) => s.results),
    [filter, setFilter] = useState("Traffic"),
    [limit, setLimit] = useState(50);
  const reviewTarget = useTourTarget("diagnostics-review");
  const laneRows =
    result?.segments.filter(
      (s) => s.laneCoverage != null && s.laneCoverage < 100,
    ) ?? [];
  // Record lists only exist when the app processed raw records itself.
  const hasRecords = Boolean(result?.unmatched.length || laneRows.length);
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <Screen topBand>
        <View {...reviewTarget}>
          <Row style={{ justifyContent: "flex-start", gap: 12 }}>
            <IconButton
              icon={ArrowLeft}
              label="Back"
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/")
              }
            />
            <T heading size={27} style={{ flex: 1 }}>
              Analysis review
            </T>
          </Row>
        </View>
        {result ? (
          <>
            {result.official ? (
              <ColabRunResults />
            ) : (
              <Card>
                <T heading size={20}>
                  Results from this app’s run
                </T>
                <T muted size={12}>
                  Counted from the raw records processed in the app.
                </T>
                <T>
                  {n(result.diagnostics.countsMatched)} traffic counts matched ·{" "}
                  {n(result.diagnostics.countsUnmatched)} unmatched
                </T>
                <T>
                  {n(result.diagnostics.collisionsMatched)} collisions matched ·{" "}
                  {n(result.diagnostics.collisionsUnmatched)} unmatched
                </T>
                <T>
                  {n(result.diagnostics.laneChecks)} segments need an aerial
                  lane check
                </T>
              </Card>
            )}
            {hasRecords && (
              <>
                <Row style={{ flexWrap: "wrap", justifyContent: "flex-start" }}>
                  {["Traffic", "Collision", "Lane checks"].map((f) => (
                    <Chip
                      key={f}
                      label={f}
                      active={filter === f}
                      onPress={() => {
                        setFilter(f);
                        setLimit(50);
                      }}
                    />
                  ))}
                </Row>
                {filter === "Lane checks"
                  ? laneRows.slice(0, limit).map((s) => (
                      <Card key={s.id}>
                        <T>
                          {displayRoad(s.road)} · {s.index} of {s.of}
                        </T>
                        <T muted size={12}>
                          {s.laneCoverage}% mapped · {s.flags.join(" · ")}
                        </T>
                      </Card>
                    ))
                  : result.unmatched
                      .filter((r) => r.kind === filter)
                      .slice(0, limit)
                      .map((r, i) => (
                        <Card key={`${r.id}-${i}`}>
                          <T>
                            {displayRoad(r.road) || "Unnamed road"} · {r.id}
                          </T>
                          <T size={13}>{r.reason}</T>
                          <T muted size={11}>
                            {r.source}
                          </T>
                        </Card>
                      ))}
                <Chip
                  label="Show more records"
                  onPress={() => setLimit((n) => n + 50)}
                />
              </>
            )}
          </>
        ) : (
          <T>No analysis has been run yet.</T>
        )}
      </Screen>
    </SafeAreaView>
  );
}

const n = (v: number) => v.toLocaleString("en-US");

/** The official run's matching results, from the team's Colab notebook. */
function ColabRunResults() {
  const { traffic, collisions, laneChecks } = colabRun;
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 4 }}>
        <T heading size={20}>
          Results from our Colab run
        </T>
        <T muted size={13} style={{ lineHeight: 19 }}>
          Our Google Colab notebook built these rankings from the City’s raw
          files. These are its matching results.
        </T>
      </View>
      <InfoSection title="Traffic counts">
        <NumberList
          rows={[
            {
              label: "Count rows matched to a segment",
              value: `${n(traffic.matched)} of ${n(traffic.rows)}`,
              strong: true,
            },
            { label: "Unmatched", value: n(traffic.unmatched) },
          ]}
        />
      </InfoSection>
      <InfoSection title="Collisions">
        <NumberList
          rows={[
            {
              label: "Crashes placed on a segment",
              value: n(collisions.placed),
              strong: true,
            },
            { label: "Unmatched", value: n(collisions.unmatched) },
            {
              label: "· No usable location",
              value: n(collisions.noUsableLocation),
            },
            {
              label: "· Not on a study road segment",
              value: n(collisions.notOnStudySegment),
            },
            {
              label: "Parking-lot crashes excluded",
              value: n(collisions.parkingLotExcluded),
            },
          ]}
        />
      </InfoSection>
      <InfoSection title="Lane checks">
        <NumberList
          rows={[
            {
              label: "Segments checked by our team",
              value: n(laneChecks.checked),
              strong: true,
            },
            { label: "Still need a check", value: n(laneChecks.stillNeeded) },
          ]}
        />
      </InfoSection>
    </View>
  );
}
