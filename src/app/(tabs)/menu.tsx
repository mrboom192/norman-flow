import { router } from "expo-router";
import {
  BookOpen,
  Calculator,
  ChartColumn,
  History,
  Scale,
  ChevronRight,
  CirclePlay,
  Clapperboard,
  ExternalLink,
  Eye,
  FolderOpen,
  Gauge,
  Globe,
  type LucideIcon,
  Map as MapIcon,
  Moon,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  Download,
  TriangleAlert,
  Lightbulb,
  CalendarRange,
  SquareTerminal,
  BookA,
  Info,
} from "lucide-react-native";
import { type ReactNode, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useDesktopLayout } from "../../components/desktopLayout";
import { OfficialNote, ourResultsTitle } from "../../components/OfficialNote";
import { openInstall, useInstallAvailable } from "../../components/Install";
import { CapacityPresets } from "../../components/CapacityPresets";
import {
  ResetAliasesButton,
  ResetMapButton,
} from "../../components/ResetActions";
import { Sheet } from "../../components/Sheet";
import { credits } from "../../config/credits";
import { useTourTarget } from "../../components/tourTargets";
import {
  Button,
  Chip,
  FileBadge,
  IconButton,
  Input,
  Row,
  Screen,
  T,
  Toggle,
} from "../../components/ui";
import { fileDisplayName } from "../../services/displayNames";
import { useFlow } from "../../store/useFlow";
import { fonts, useTheme } from "../../theme";
import { appColors } from "../../theme/palette";

type MenuSheet = "" | "files" | "analysis" | "remove" | "undo" | "capacity";

export default function Menu() {
  const desktop = useDesktopLayout();
  const installAvailable = useInstallAvailable();
  const c = useTheme(),
    state = useFlow(),
    [distance, setDistance] = useState(String(state.settings.matchDistance)),
    [sheet, setSheet] = useState<MenuSheet>(""),
    [remove, setRemove] = useState(""),
    [segment, setSegment] = useState(""),
    [lanes, setLanes] = useState(""),
    [status, setStatus] = useState(""),
    [capacityMode, setCapacityMode] = useState<"view" | "edit">("view");
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const dataTarget = useTourTarget("menu-data", scroll);
  const appearanceTarget = useTourTarget("menu-appearance", scroll);
  function saveSettings() {
    const meters = Number(distance);
    if (!Number.isFinite(meters) || meters <= 0) {
      setStatus("Enter a match distance greater than zero.");
      return;
    }
    const overrides = { ...state.settings.laneOverrides };
    if (segment) {
      if (!state.results?.segments.some((s) => s.id === segment)) {
        setStatus("Select a valid segment from the list.");
        return;
      }
      const n = Number(lanes);
      if (!Number.isInteger(n) || n < 1 || n > 12) {
        setStatus("Enter a lane count from 1 to 12.");
        return;
      }
      overrides[segment] = n;
    }
    try {
      state.rerun({
        ...state.settings,
        matchDistance: meters,
        laneOverrides: overrides,
      });
      setStatus("Settings saved and analysis rerun.");
    } catch (e) {
      setStatus(String(e));
    }
  }
  const openLink = (url: string) =>
    Linking.openURL(url).catch(() => setStatus("Unable to open the browser."));
  const uploadedCount = state.files.filter(
    (f) => (f.source ?? "uploaded") === "uploaded",
  ).length;
  const overrideCount = Object.keys(state.settings.laneOverrides).length;
  const mapWasReset = () =>
    setStatus("Map reset. Only our 2026 base data remains.");

  return (
    <View style={{ flex: 1 }}>
      <Screen
        wide
        scrollRef={scroll}
        backgroundColor={desktop ? c.dataSurface : undefined}
        style={{ gap: 24 }}
      >
        {desktop ? (
          <Row style={{ paddingVertical: 6 }}>
            <T heading size={34}>
              Settings & resources
            </T>
            <Button
              icon={Upload}
              label="Add new data & re-rank"
              onPress={() => router.push("/import")}
            />
          </Row>
        ) : (
          <T heading size={30}>
            Menu
          </T>
        )}

        <View
          style={{
            gap: 24,
            ...(desktop && { flexDirection: "row", alignItems: "flex-start" }),
          }}
        >
          <View style={{ gap: 24, ...(desktop && { flex: 1, minWidth: 0 }) }}>
            <View {...dataTarget}>
              <Section
                title={desktop ? "Analysis & files" : "Data"}
                desktop={desktop}
                icon={FolderOpen}
              >
                <View style={{ marginBottom: 10 }}>
                  <OfficialNote title={ourResultsTitle} />
                </View>
                {!desktop && (
                  <View style={{ gap: 6, marginBottom: 12 }}>
                    <Button
                      icon={Upload}
                      label="Add new data & re-rank"
                      onPress={() => router.push("/import")}
                    />
                    <T muted size={12}>
                      Import results from the Excel tool and preview changes
                      before saving.
                    </T>
                  </View>
                )}
                <MenuRow
                  icon={FolderOpen}
                  title="Data files"
                  subtitle={
                    state.files.length
                      ? `${state.files.length} in use${uploadedCount ? ` · ${uploadedCount} uploaded` : ""}`
                      : "No files yet"
                  }
                  onPress={() => setSheet("files")}
                />
                <MenuRow
                  icon={ShieldCheck}
                  title="Restore our 2026 results"
                  subtitle="Reload the bundled results and clear uploads"
                  onPress={() => {
                    state.restoreOfficial();
                    setStatus(
                      "Our 2026 results restored. Undo last analysis run brings back your previous data.",
                    );
                  }}
                />
                {state.previous && (
                  <MenuRow
                    icon={Undo2}
                    title="Undo last analysis run"
                    subtitle="Restore the previous files and results"
                    onPress={() => setSheet("undo")}
                  />
                )}
                <MenuRow
                  icon={SlidersHorizontal}
                  title="Analysis settings"
                  subtitle={`Match distance ${state.settings.matchDistance} m${overrideCount ? ` · ${overrideCount} lane override${overrideCount === 1 ? "" : "s"}` : ""}`}
                  onPress={() => setSheet("analysis")}
                />
              </Section>
            </View>

            <View {...appearanceTarget}>
              <Section title="Appearance" desktop={desktop} icon={Palette}>
                <MenuRow
                  icon={Moon}
                  title="Dark mode"
                  trailing={
                    <Toggle
                      accessibilityLabel="Dark mode"
                      value={state.dark}
                      onValueChange={(dark) => state.set({ dark })}
                    />
                  }
                />
                <MenuRow
                  icon={Eye}
                  title="Colorblind-friendly colors"
                  subtitle="Uses colors that people with red-green color blindness can tell apart."
                  trailing={
                    <Toggle
                      accessibilityLabel="Colorblind-friendly colors"
                      value={state.colorblindMode}
                      onValueChange={(colorblindMode) =>
                        state.set({ colorblindMode })
                      }
                    />
                  }
                />
                <View
                  style={{
                    minHeight: 64,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    borderTopWidth: 1,
                    borderColor: c.divider,
                  }}
                >
                  <IconTile icon={Palette} />
                  <View style={{ flex: 1 }}>
                    <T size={14} style={{ fontFamily: fonts.bold }}>
                      App color
                    </T>
                  </View>
                  <Row style={{ gap: 0 }}>
                    {appColors.map(([name, color]) => {
                      const active = state.primary === color;
                      return (
                        <Pressable
                          key={color}
                          accessibilityLabel={`${name} app color`}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => state.set({ primary: color })}
                          style={{
                            width: 44,
                            height: 44,
                            justifyContent: "center",
                            alignItems: "center",
                          }}
                        >
                          <View
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 17,
                              padding: 3,
                              borderWidth: 2,
                              borderColor: active ? c.ink : "transparent",
                            }}
                          >
                            <View
                              style={{
                                flex: 1,
                                borderRadius: 14,
                                backgroundColor: color,
                              }}
                            />
                          </View>
                        </Pressable>
                      );
                    })}
                  </Row>
                </View>
              </Section>
            </View>
          </View>
          <View
            style={{ gap: 24, ...(desktop && { width: 390, flexShrink: 0 }) }}
          >
            <Section
              title="About this analysis"
              desktop={desktop}
              icon={BookOpen}
            >
              <MenuRow
                icon={Calculator}
                title="How a score is calculated"
                subtitle="V/C rank + collision rank, with a real example"
                onPress={() => router.push("/about/score")}
              />
              <MenuRow
                icon={ChartColumn}
                title="Crash data"
                subtitle="By segment, ward and year; intersection or along the road"
                onPress={() => router.push("/about/crashes")}
              />
              <MenuRow
                icon={Scale}
                title="What’s strong / what’s missing"
                subtitle="Strengths, data gaps and our recommendations"
                onPress={() => router.push("/about/strengths")}
              />
              <MenuRow
                icon={BookOpen}
                title="Sources"
                subtitle="Every data source behind the map"
                onPress={() => router.push("/about/sources")}
              />
              <MenuRow
                icon={History}
                title="Timeline & lessons learned"
                subtitle="How the project went and what we learned"
                onPress={() => router.push("/about/timeline")}
              />
              <MenuRow
                icon={TriangleAlert}
                title="Watch list"
                subtitle="Segments at or near capacity (V/C 0.75 and up)"
                onPress={() => router.push("/about/watch")}
              />
              <MenuRow
                icon={CalendarRange}
                title="Year by year"
                subtitle="#1 segment each count year, and each year’s top 10"
                onPress={() => router.push("/about/yearly")}
              />
              <MenuRow
                icon={Lightbulb}
                title="Recommendations"
                subtitle="Our 4 recommendations: based on, and what to do"
                onPress={() => router.push("/about/recommendations")}
              />
              <MenuRow
                icon={BookA}
                title="Glossary"
                subtitle="V/C, capacity, LOS E and other terms in plain English"
                onPress={() => router.push("/about/glossary")}
              />
              <MenuRow
                icon={SquareTerminal}
                title="Google Colab tool"
                subtitle="Walkthrough video, open the notebook, files you’ll need"
                onPress={() => router.push("/about/colab")}
              />
              <MenuRow
                icon={Download}
                title="Downloads"
                subtitle="City count files, our results and tools"
                onPress={() => router.push("/about/downloads")}
              />
              <MenuRow
                icon={Info}
                title="About Norman Flow"
                subtitle="Team, course, data dates and app version"
                onPress={() => router.push("/about/team")}
              />
            </Section>

            <Section title="Help" desktop={desktop} icon={CirclePlay}>
              {installAvailable && (
                <MenuRow
                  icon={Download}
                  title="Install app"
                  subtitle="Add Norman Flow to your home screen or desktop"
                  onPress={openInstall}
                />
              )}
              <MenuRow
                icon={Clapperboard}
                title="Reusable tools videos"
                subtitle="Excel, Colab and Power BI tutorials"
                onPress={() => router.push("/videos")}
              />
              <View style={{ gap: 10, paddingTop: 12 }}>
                <Button
                  icon={CirclePlay}
                  label="Replay tutorial"
                  onPress={() => router.push("/welcome")}
                  style={desktop ? { alignSelf: "flex-start" } : undefined}
                />
                {!desktop && <ResetMapButton onDone={mapWasReset} />}
              </View>
            </Section>

            <Section title="Resources" desktop={desktop} icon={Globe}>
              <MenuRow
                icon={Gauge}
                title="ACOG network capacities"
                subtitle={
                  state.settings.capacityPreset
                    ? `What-if preset in use: ${state.settings.capacityPreset.name}`
                    : "LOS E capacity used for V/C · PDF and presets"
                }
                onPress={() => {
                  setCapacityMode("view");
                  setSheet("capacity");
                }}
              />
              <MenuRow
                icon={Globe}
                title="City of Norman interactive map"
                subtitle="Aerials for counting lanes"
                external
                onPress={() => openLink("https://www.normanok.gov")}
              />
              <MenuRow
                icon={MapIcon}
                title="City Council ward map"
                subtitle="All 8 wards"
                external
                onPress={() => openLink("https://www.normanok.gov")}
              />
            </Section>
            {desktop && (
              <Section title="Map reset" desktop icon={Trash2}>
                <T muted size={13} style={{ marginBottom: 10 }}>
                  Clear added map data and restore the bundled analysis.
                </T>
                <ResetMapButton
                  onDone={mapWasReset}
                  style={{ alignSelf: "flex-start" }}
                />
              </Section>
            )}
          </View>
        </View>

        {Boolean(status || state.persistenceError) && (
          <T size={12} accessibilityLiveRegion="polite">
            {status || `Could not save device data: ${state.persistenceError}`}
          </T>
        )}

        <View style={{ alignItems: "center", gap: 4, paddingTop: 4 }}>
          <T heading size={15}>
            Norman Flow
          </T>
          {credits.map((line) => (
            <T key={line} muted size={12} style={{ textAlign: "center" }}>
              {line}
            </T>
          ))}
        </View>
      </Screen>

      <Sheet
        title={
          sheet === "files"
            ? "Data files"
            : sheet === "analysis"
              ? "Analysis settings"
              : sheet === "remove"
                ? "Remove this file?"
                : sheet === "undo"
                  ? "Undo the last run?"
                  : capacityMode === "edit"
                    ? "Edit LOS E capacities"
                    : "LOS E capacities"
        }
        visible={!!sheet}
        onClose={() => setSheet("")}
      >
        {sheet === "files" ? (
          <>
            <Button
              icon={Upload}
              label="Add or replace files"
              onPress={() => {
                setSheet("");
                router.push("/import");
              }}
            />
            {(["base", "uploaded"] as const).map((source) => {
              const files = state.files.filter(
                (f) => (f.source ?? "uploaded") === source,
              );
              return (
                <View key={source} style={{ gap: 4 }}>
                  <T heading size={17}>
                    {source === "base" ? "Included with the app" : "Uploaded"}
                  </T>
                  <T muted size={12}>
                    {source === "base"
                      ? "Uploaded road and ward layers take precedence over these."
                      : "Saved on this device. Removing a layer falls back to the included data."}
                  </T>
                  {!files.length && (
                    <T muted size={13} style={{ paddingVertical: 10 }}>
                      {source === "base"
                        ? "No base files included in this build."
                        : "No uploaded files yet."}
                    </T>
                  )}
                  {files.map((f, i) => (
                    <Row
                      key={`${f.source ?? "uploaded"}:${f.name}`}
                      style={{
                        minHeight: 64,
                        gap: 12,
                        borderTopWidth: i ? 1 : 0,
                        borderColor: c.divider,
                      }}
                    >
                      <FileBadge label={f.type} />
                      <View style={{ flex: 1 }}>
                        <T size={13} style={{ fontFamily: fonts.bold }}>
                          {fileDisplayName(f)}
                        </T>
                        <T muted size={11}>
                          {f.referenceOnly
                            ? `${f.summary} · Source reference`
                            : f.summary}
                        </T>
                      </View>
                      {source === "uploaded" && (
                        <IconButton
                          icon={Trash2}
                          label={`Remove ${fileDisplayName(f)}`}
                          onPress={() => {
                            setRemove(f.name);
                            setSheet("remove");
                          }}
                          style={{ borderWidth: 0 }}
                        />
                      )}
                    </Row>
                  ))}
                </View>
              );
            })}
          </>
        ) : sheet === "analysis" ? (
          <>
            <SheetLabel
              title="Traffic matching distance"
              body="How close a count point must be to a segment, in meters."
            />
            <Input
              keyboardType="numeric"
              value={distance}
              onChangeText={setDistance}
              accessibilityLabel="Match distance in meters"
            />
            <SheetLabel
              title="Lane overrides"
              body="Pick a segment and enter its verified lane count. Overrides are kept on every rerun."
            />
            {state.results?.segments.length ? (
              <>
                <Input
                  search
                  value={segment}
                  onChangeText={setSegment}
                  placeholder="Search for a segment ID"
                />
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {state.results.segments
                    .filter(
                      (s) => !segment || s.id.includes(segment.toUpperCase()),
                    )
                    .slice(0, 6)
                    .map((s) => (
                      <Chip
                        key={s.id}
                        label={s.id}
                        active={segment === s.id}
                        onPress={() => {
                          setSegment(s.id);
                          setLanes(
                            String(
                              state.settings.laneOverrides[s.id] ??
                                s.lanes ??
                                "",
                            ),
                          );
                        }}
                      />
                    ))}
                </View>
                <Input
                  value={lanes}
                  onChangeText={setLanes}
                  placeholder="Verified lane count"
                  keyboardType="number-pad"
                />
                {overrideCount > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      state.rerun({ ...state.settings, laneOverrides: {} })
                    }
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <T
                      size={13}
                      style={{ fontFamily: fonts.bold, color: c.primaryText }}
                    >
                      Clear {overrideCount} lane override
                      {overrideCount === 1 ? "" : "s"} & re-rank
                    </T>
                  </Pressable>
                )}
              </>
            ) : (
              <T muted size={12}>
                Import road segments to set lane overrides.
              </T>
            )}
            <SheetLabel
              title="Column aliases"
              body={
                Object.keys(state.aliases).length
                  ? "Custom column mappings saved during import:"
                  : "Standard aliases are active. New column mappings are saved during import."
              }
            />
            {Object.entries(state.aliases).map(([field, values]) => (
              <T key={field} size={12}>
                {field}: {values?.join(", ")}
              </T>
            ))}
            <ResetAliasesButton />
            <SheetLabel
              title="LOS E capacities"
              body="Capacity presets (what-if tests) live with the ACOG table."
            />
            <Button
              outline
              label="Open capacity presets"
              onPress={() => {
                setCapacityMode("view");
                setSheet("capacity");
              }}
            />
            <Button label="Save & re-rank" onPress={saveSettings} />
            {!!status && (
              <T size={12} accessibilityLiveRegion="polite">
                {status}
              </T>
            )}
          </>
        ) : sheet === "remove" ? (
          <>
            <T>
              {fileDisplayName(
                state.files.find((f) => f.name === remove) ?? { name: remove },
              )}
            </T>
            <T muted>
              Rankings will be recalculated without this file. The previous run
              can be restored.
            </T>
            <Button
              label="Remove & re-rank"
              onPress={() => {
                state.remove(remove);
                setSheet("files");
              }}
            />
          </>
        ) : sheet === "undo" ? (
          <>
            <T muted>
              Your previous input files, analysis settings and results will be
              restored.
            </T>
            <Button
              label="Restore previous run"
              onPress={() => {
                state.undo();
                setSheet("");
              }}
            />
          </>
        ) : (
          <CapacityPresets mode={capacityMode} onMode={setCapacityMode} />
        )}
      </Sheet>
    </View>
  );
}

function Section({
  title,
  children,
  desktop,
  icon: Icon,
}: {
  title: string;
  children: ReactNode;
  desktop?: boolean;
  icon: LucideIcon;
}) {
  const c = useTheme();
  if (desktop)
    return (
      <View
        style={{
          backgroundColor: c.surface,
          borderColor: c.border,
          borderWidth: 1,
          borderRadius: 22,
          padding: 20,
          gap: 4,
        }}
      >
        <Row
          style={{ justifyContent: "flex-start", gap: 10, marginBottom: 10 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: c.primaryTint,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon size={18} color={c.primaryText} />
          </View>
          <T heading size={22}>
            {title}
          </T>
        </Row>
        {children}
      </View>
    );
  return (
    <View style={{ gap: 2 }}>
      <T heading size={19} style={{ marginBottom: 4 }}>
        {title}
      </T>
      {children}
    </View>
  );
}

function MenuRow({
  icon: Icon,
  title,
  subtitle,
  onPress,
  trailing,
  external = false,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  external?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? (external ? "link" : "button") : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderTopWidth: 1,
        borderColor: c.divider,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <IconTile icon={Icon} />
      <View style={{ flex: 1 }}>
        <T size={14} style={{ fontFamily: fonts.bold }}>
          {title}
        </T>
        {!!subtitle && (
          <T muted size={12}>
            {subtitle}
          </T>
        )}
      </View>
      {trailing ??
        (onPress &&
          (external ? (
            <ExternalLink size={17} color={c.muted} />
          ) : (
            <ChevronRight size={18} color={c.muted} />
          )))}
    </Pressable>
  );
}

function SheetLabel({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ gap: 2, marginTop: 4 }}>
      <T heading size={17}>
        {title}
      </T>
      <T muted size={12}>
        {body}
      </T>
    </View>
  );
}

function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  const c = useTheme();
  return (
    <View
      style={{
        width: 38,
        height: 38,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.dataSurface,
      }}
    >
      <Icon size={19} color={c.ink} />
    </View>
  );
}
