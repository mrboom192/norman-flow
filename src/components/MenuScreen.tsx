import { router } from "expo-router";
import {
  BookOpen,
  Calculator,
  ChartColumn,
  ClipboardList,
  Clock,
  History,
  Scale,
  ChevronRight,
  CirclePlay,
  Play,
  Clapperboard,
  ExternalLink,
  Bold,
  CaseSensitive,
  Eye,
  FolderOpen,
  Gauge,
  GitCompare,
  Globe,
  type LucideIcon,
  Map as MapIcon,
  Moon,
  Pin,
  Palette,
  RotateCcw,
  Type,
  ShieldCheck,
  ListOrdered,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  Wrench,
  Download,
  TriangleAlert,
  Lightbulb,
  CalendarRange,
  SquareTerminal,
  FileSpreadsheet,
  BookA,
  Info,
  Bookmark,
  FileUp,
  Pencil,
  Save,
  CircleUser,
  LogIn,
  LogOut,
  Star,
  Database,
  ChevronDown,
  Settings as SettingsIcon,
  Inbox as InboxIcon,
  MessageSquareWarning,
  FileClock,
} from "lucide-react-native";
import { Fragment, type ReactNode, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useDesktopLayout } from "./desktopLayout";
import { InfoPage } from "./InfoPage";
import {
  menuGroup,
  menuGroups,
  type MenuGroupId,
  updateGroups,
} from "../config/menuGroups";
import { openInstall, useInstallAvailable } from "./Install";
import { CapacityPresets } from "./CapacityPresets";
import { CapacityLevelPicker, CombinedWeighting } from "./CapacityTools";
import { Construction } from "lucide-react-native";
import { weightLabel } from "../analysis/rankings";
import { levelName, levelOf } from "../analysis/roadChanges";
import { describeWhen } from "./WhatChanged";
import { GuestNotice, AccountSheet } from "./AccountSheets";
import {
  FontOptions,
  TextSizeOptions,
  visionDefaults,
  visionIsDefault,
  VisionPreview,
} from "./VisionOptions";
import {
  ResetAliasesButton,
  useRestoreLabel,
  useRestoreOriginal,
} from "./ResetActions";
import { Sheet } from "./Sheet";
import { useSignOutConfirm } from "./AccountConfirm";
import { fontChoices, textSizes } from "../theme/vision";
import { ConfirmDialog } from "./ConfirmDialog";
import { demoReset } from "../services/demoReset";
import { dialogs } from "../config/dialogs";
import { download } from "../services/download";
import { useTabScrollTop } from "../services/tabScroll";
import {
  deleteFromCloud,
  renameInCloud,
  saveToCloud,
  signOut,
} from "../services/cloud/session";
import {
  cleanVersionName,
  formatSavedAt,
  type SavedVersion,
  versionFileName,
  versionToFile,
} from "../services/savedVersions";
import { creditsLines } from "../config/credits";
import { useTourTarget } from "./tourTargets";
import {
  Button,
  CriticalButton,
  FileBadge,
  IconButton,
  Input,
  Row,
  Screen,
  nativeLabel,
  T,
  Toggle,
  HeaderBand,
  boxRadius,
} from "./ui";
import { fileDisplayName } from "../services/displayNames";
import { askInChat, QuestionList } from "./ChatQuestions";
import { FocusFade } from "./motion";
import { cityLinks } from "../config/cityLinks";
import { glossary } from "../config/glossary";
import { didYouMean } from "../services/fuzzy";
import { isOnline, showOfflineMessage } from "../services/network";
import { colab } from "../config/insightPages";
import { teamWalkthrough } from "../config/videos";
import { HeaderButtons } from "./HeaderButtons";
import { TeamWalkthrough } from "./WalkthroughVideo";
import { tourNames, tourStepsFor } from "../config/tours";
import {
  adminOnlyNote,
  isAdminWord,
  searchMenu,
  type Searchable,
} from "../services/menuSearch";
import { stopComparing } from "../services/compareVersions";
import { setForYouHidden } from "../services/homePins";
import {
  effectiveWatchLine,
  tourAccessState,
  useFlow,
  useIsAdmin,
} from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { appColors, defaultPrimary, toggleThumb } from "../theme/palette";
import { formatWatchLine, watchLineLabel } from "../config/watchLine";
import { WatchLineControl } from "./WatchLineControl";
import { currentDataLabel } from "../services/dataset";
import { DataYearsLine } from "./DataYears";

type MenuSheet = "" | "files" | "analysis" | "remove" | "undo" | "capacity";

/** One Menu item; `render` replaces the standard row (buttons, swatches). */
/** Menu items only City admins see (with the whole Update data group). */
export const adminOnlyEntries = new Set([
  "timeline",
  "downloads",
  "excel",
  "colab",
]);

type MenuEntry = Searchable & {
  key: string;
  icon: LucideIcon;
  onPress?: () => void;
  trailing?: ReactNode;
  external?: boolean;
  /** Reset/warning action: red icon and title, muted subtitle. */
  danger?: boolean;
  /** Return nothing to fall back to the standard row (e.g. in search results). */
  render?: (inResults: boolean) => ReactNode | undefined;
  /** false: only reachable from search (shown elsewhere in the layout). */
  inSection?: boolean;
  /** Shown first in its section, before the A–Z items (the team video). */
  pinFirst?: boolean;
  /** Shown last in its section, after the A–Z items. */
  pinLast?: boolean;
  /** A fixed position in its section instead of A–Z. */
  order?: number;
  /** Opens a new page: the row shows a chevron (sheets and switches don't). */
  page?: boolean;
  /** Update data only: Update, Saved versions or Start over. */
  sub?: string;
};

/**
 * The Menu (no group): search, the quick tiles, who's signed in, one list of
 * groups and Sign out. With a group: that group's page (/section/<id>).
 */
export function MenuScreen({ group }: { group?: MenuGroupId } = {}) {
  const desktop = useDesktopLayout();
  const installAvailable = useInstallAvailable();
  const c = useTheme(),
    state = useFlow(),
    [distance, setDistance] = useState(String(state.settings.matchDistance)),
    [sheet, setSheet] = useState<MenuSheet>(""),
    [remove, setRemove] = useState(""),
    [status, setStatus] = useState(""),
    [capacityMode, setCapacityMode] = useState<"view" | "edit">("view"),
    [query, setQuery] = useState("");
  // Reset appearance: Navy, and text size back to following the device.
  const resetAppearance = () =>
    state.set({ primary: defaultPrimary, ...visionDefaults });
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useTabScrollTop(group ? null : "/menu", scroll);
  const dataTarget = useTourTarget("menu-data", scroll);
  const appearanceTarget = useTourTarget("menu-appearance", scroll);
  const displayTarget = useTourTarget("settings-display", scroll);
  const savedTarget = useTourTarget("menu-saved", scroll);
  const resourcesTarget = useTourTarget("menu-resources", scroll);
  const feedbackTarget = useTourTarget("menu-feedback", scroll);
  const inboxTarget = useTourTarget("menu-inbox", scroll);
  const admin = useIsAdmin();
  const inboxUnread = useFlow((st) => st.inboxUnread);
  const sentReportCount = useFlow((st) => st.sentReports.length);
  const helpTarget = useTourTarget("menu-help", scroll);
  const tourResume = useFlow((s) => s.tourResume);
  const cloudAvailable = useFlow((s) => s.cloudAvailable);
  const accountTarget = useTourTarget("menu-account", scroll);
  const tilesTarget = useTourTarget("menu-tiles", scroll);
  const listTarget = useTourTarget("menu-list", scroll);
  const updateTarget = useTourTarget("menu-update", scroll);
  const fixFormatTarget = useTourTarget("update-fixformat", scroll);
  const restoreTarget = useTourTarget("update-restore", scroll);
  const searchTarget = useTourTarget("menu-search", scroll);
  const groupListTarget = useTourTarget("menu-group-list", scroll);
  const updateToolsTarget = useTourTarget("update-tools", scroll);
  const settingsMoreTarget = useTourTarget("settings-more", scroll);
  const user = useFlow((s) => s.cloudUser);
  const [signingIn, setSigningIn] = useState(false);
  // Sign out asks first (src/components/AccountConfirm.tsx).
  const signOutConfirm = useSignOutConfirm(() => {
    void signOut()
      .then(() => setStatus("Signed out."))
      .catch((e) => setStatus(e instanceof Error ? e.message : String(e)));
  });
  function saveSettings() {
    const meters = Number(distance);
    if (!Number.isFinite(meters) || meters <= 0) {
      setStatus("Enter a match distance greater than zero.");
      return;
    }
    try {
      state.rerun({
        ...state.settings,
        matchDistance: meters,
      });
      setStatus("Settings saved and analysis rerun.");
    } catch (e) {
      setStatus(String(e));
    }
  }
  const openLink = (url: string) => {
    if (!isOnline()) return showOfflineMessage();
    Linking.openURL(url).catch(() => setStatus("Unable to open the browser."));
  };
  const uploadedCount = state.files.filter(
    (f) => (f.source ?? "uploaded") === "uploaded",
  ).length;
  const restoreTitle = useRestoreLabel();
  const restore = useRestoreOriginal((savedName) =>
    setStatus(
      savedName
        ? `Saved “${savedName}” in Saved versions. Original rankings restored.`
        : "Original rankings restored. Undo last analysis run brings back your previous data.",
    ),
  );

  // Every Menu item, in display order. The sections and the search results
  // are both drawn from this list, so anything added here is searchable.
  const allEntries: MenuEntry[] = [
    {
      key: "import",
      page: true,
      section: "Update data",
      sub: "Update",
      order: 1,
      title: "Add new data & re-rank",
      keywords: "upload import results csv update new year",
      icon: Upload,
      onPress: () => router.push("/import"),
      render: (searching) =>
        searching ? undefined : (
          <View key="import" style={{ gap: 6, paddingVertical: 14 }}>
            <Button
              icon={Upload}
              label="Add new data & re-rank"
              onPress={() => router.push("/import")}
            />
            <T muted size={12}>
              Choose a new year of traffic counts or crash data (any file name).
              You’ll see a preview before anything is saved.
            </T>
          </View>
        ),
    },
    {
      key: "fixFormat",
      section: "Update data",
      sub: "Update",
      order: 1.5,
      title: "Fix file format",
      subtitle: "Rearrange a count or crash file",
      keywords:
        "format layout columns rearrange reorder header csv convert sheet wrong columns typo clean",
      icon: Wrench,
      page: true,
      onPress: () => router.push("/fix-format"),
    },
    {
      key: "importReports",
      section: "Update data",
      sub: "Update",
      order: 1.7,
      title: "Import reports",
      subtitle: "Every row of each import, and why",
      keywords:
        "import report rows skipped unmatched not used duplicates parking lot outside norman cleaning log row numbers fix my file",
      icon: ClipboardList,
      page: true,
      onPress: () => router.push("/import-reports"),
    },
    {
      key: "files",
      section: "Update data",
      sub: "Update",
      order: 3,
      title: "Data files",
      subtitle: state.files.length
        ? `${state.files.length} in use${uploadedCount ? ` · ${uploadedCount} uploaded` : ""}`
        : "No files yet",
      keywords: "uploaded files remove replace base",
      icon: FolderOpen,
      onPress: () => setSheet("files"),
    },
    {
      key: "what-changed",
      section: "Update data",
      sub: "Update",
      order: 2,
      title: "What changed last update",
      subtitle: state.lastChange
        ? `${state.lastChange.label} · ${describeWhen(state.lastChange.at)}`
        : "No updates yet",
      keywords: "changes compare top 10 moved watch line newly ranked update",
      icon: GitCompare,
      onPress: () => state.set({ changeOpen: true }),
    },
    {
      key: "restore",
      section: "Update data",
      sub: "Start over",
      order: 1,
      title: restoreTitle,
      subtitle: "Back to the latest official data",
      keywords:
        "restore original rankings reset map official base data our 2026 results clear uploads start over",
      icon: ShieldCheck,
      // A reset: red icon and title. Asks Restore / Cancel first.
      danger: true,
      onPress: restore.ask,
    },
    ...(state.previous
      ? [
          {
            key: "undo",
            section: "Update data",
            sub: "Start over",
            order: 2,
            title: "Undo last analysis run",
            subtitle: "Previous files and results",
            keywords: "revert back previous",
            icon: Undo2,
            onPress: () => setSheet("undo"),
          },
        ]
      : []),
    {
      key: "analysis",
      section: "Update data",
      sub: "Update",
      order: 6,
      title: "Analysis settings",
      subtitle: `Match distance ${state.settings.matchDistance} m`,
      keywords:
        "match distance lane overrides column aliases capacity advanced",
      icon: SlidersHorizontal,
      onPress: () => setSheet("analysis"),
    },
    {
      key: "versions",
      section: "Update data",
      sub: "Saved versions",
      order: 1,
      title: "Saved versions",
      subtitle: "Save or open rankings",
      keywords:
        "save load rename delete download json file version draft backup snapshot sign in sign out log in account username password create account forgot password sync",
      icon: Bookmark,
      render: () => <SavedVersionsPanel key="versions" />,
    },
    {
      key: "appearance",
      section: "Settings",
      title: "Appearance",
      subtitle: "App color, font and text size",
      keywords:
        "appearance look theme color font text size vision dropdown preview",
      icon: Palette,
      order: 1,
      render: (inResults) =>
        inResults ? undefined : <AppearanceGroup key="appearance" />,
    },
    {
      key: "compare-versions",
      section: "Update data",
      sub: "Update",
      order: 9,
      title: "Compare versions",
      subtitle: "A Compare button on every screen",
      keywords:
        "before after compare versions uploads original added 2027 side by side",
      icon: GitCompare,
      trailing: (
        <Toggle
          accessibilityLabel="Compare versions"
          value={state.compareMode}
          onValueChange={(on) => {
            state.set({ compareMode: on });
            if (!on) stopComparing();
          }}
        />
      ),
    },
    {
      key: "dark",
      section: "Settings",
      order: 2,
      title: "Dark mode",
      keywords: "theme night black light",
      icon: Moon,
      trailing: (
        <Toggle
          accessibilityLabel="Dark mode"
          value={state.dark}
          onValueChange={(dark) => state.set({ dark })}
        />
      ),
    },
    {
      key: "for-you",
      section: "Settings",
      order: 5,
      title: "Show ‘For you’ on Home",
      subtitle: "Pinned and recently viewed",
      keywords: "for you pins pinned recent recently viewed home hide show",
      icon: Pin,
      trailing: (
        <Toggle
          accessibilityLabel="Show ‘For you’ on Home"
          value={!state.forYouHidden}
          onValueChange={(show) => {
            setForYouHidden(!show);
          }}
        />
      ),
    },
    // Settings → Admin: City admins only (never listed, or found in search,
    // for anyone else). Add more admin settings to AdminGroup.
    ...(admin
      ? [
          {
            key: "admin",
            section: "Settings",
            order: 8,
            title: "Admin",
            subtitle: "Your watch line (only changes your view)",
            keywords: `admin city of norman watch line watch list v/c threshold ${watchLineLabel}`,
            icon: ShieldCheck,
            render: () => <AdminGroup key="admin" />,
          } satisfies MenuEntry,
        ]
      : []),
    {
      key: "colorblind",
      section: "Settings",
      order: 4,
      title: "Colorblind-friendly colors",
      subtitle: "Safe for red-green color blindness",
      keywords: "color blind accessibility accessible palette contrast",
      icon: Eye,
      trailing: (
        <Toggle
          accessibilityLabel="Colorblind-friendly colors"
          value={state.colorblindMode}
          onValueChange={(colorblindMode) => state.set({ colorblindMode })}
        />
      ),
    },
    {
      key: "color",
      section: "Settings",
      title: "App color",
      keywords:
        "accent theme navy red orange yellow green blue purple plum pink white brown black header",
      icon: Palette,
      // In Settings it's a dropdown inside Appearance; here for search.
      inSection: false,
      render: () => <SettingDropdown key="color" kind="color" />,
    },
    {
      key: "text-size",
      section: "Settings",
      title: "Text size",
      subtitle: "Small, Default, Large or Extra large",
      keywords:
        "vision font size bigger larger smaller zoom accessibility read low vision dynamic type",
      icon: Type,
      inSection: false,
      render: () => <SettingDropdown key="text-size" kind="size" />,
    },
    {
      key: "font",
      section: "Settings",
      title: "Font",
      subtitle: "Default or Easy-read",
      keywords:
        "vision typeface dyslexia dyslexic atkinson hyperlegible easy read legible accessibility spacing",
      icon: CaseSensitive,
      inSection: false,
      render: () => <SettingDropdown key="font" kind="font" />,
    },
    {
      key: "bold-text",
      section: "Settings",
      order: 3,
      title: "Bold text",
      keywords: "vision heavier weight thicker accessibility",
      icon: Bold,
      trailing: (
        <Toggle
          accessibilityLabel="Bold text"
          value={state.boldText}
          onValueChange={(boldText) => state.set({ boldText })}
        />
      ),
    },
    {
      key: "reset-appearance",
      section: "Settings",
      order: 7,
      title: "Reset appearance",
      keywords: "default navy color theme text size font bold vision",
      icon: RotateCcw,
      onPress: resetAppearance,
      render: (inResults) =>
        inResults ? undefined : (
          <View key="reset-appearance" style={{ paddingVertical: 12 }}>
            <Button
              outline
              icon={RotateCcw}
              label="Reset appearance"
              disabled={
                state.primary === defaultPrimary && visionIsDefault(state)
              }
              onPress={resetAppearance}
              style={{ alignSelf: "flex-start" }}
            />
          </View>
        ),
    },
    {
      key: "score",
      page: true,
      section: "How it works",
      order: 1,
      title: "How a score is calculated",
      keywords: "combined ranking method formula",
      icon: Calculator,
      onPress: () => router.push("/about/score"),
    },
    {
      key: "crashes",
      page: true,
      section: "Crashes",
      order: 1,
      title: "Crash data",
      subtitle: "By segment, ward and year",
      keywords: "collisions accidents police factors",
      icon: ChartColumn,
      onPress: () => router.push("/about/crashes"),
    },
    {
      key: "data-in-analysis",
      page: true,
      section: "Data",
      order: 1,
      title: "Data in this analysis",
      keywords:
        "data cards segments wards lanes traffic counts collisions road types capacity coverage diagnostics 383 119",
      icon: Database,
      onPress: () => router.push("/about/data"),
    },
    // What-if settings (Data): the Combined weighting, the capacity level
    // and road changes. Personal; the official rankings don't change.
    {
      key: "weighting",
      section: "Data",
      order: 2,
      title: "Combined weighting",
      subtitle: weightLabel(state.settings.combinedWeight),
      keywords:
        "weight weighting combined score balance v/c collisions percent slider 50 50 70 30 what if",
      icon: Scale,
      render: () => (
        <View style={{ paddingVertical: 12 }}>
          <CombinedWeighting />
        </View>
      ),
    },
    {
      key: "capacity-level",
      section: "Data",
      order: 3,
      title: "Capacity level",
      subtitle: `${levelName(levelOf(state.settings))}${levelOf(state.settings) === "c" ? " (what-if)" : " (official)"}`,
      keywords:
        "los c los e level of service capacity full comfortable what if",
      icon: Gauge,
      render: () => (
        <View style={{ paddingVertical: 12 }}>
          <CapacityLevelPicker />
        </View>
      ),
    },
    {
      key: "road-changes",
      page: true,
      section: "Data",
      order: 4,
      title: "Road changes",
      subtitle: (() => {
        const n = (state.results?.segments ?? []).filter((x) => x.roadChange).length;
        return n ? `${n} changed segment${n === 1 ? "" : "s"}` : "Construction and lane changes";
      })(),
      keywords:
        "construction lane change road type closed lanes override what if official road change",
      icon: Construction,
      onPress: () => router.push("/road-changes"),
    },
    // City admins also find it with their tools (Update data).
    {
      key: "road-changes-admin",
      page: true,
      section: "Update data",
      sub: "Update",
      order: 3,
      title: "Road changes",
      subtitle: "Make a road change official",
      keywords: "construction lane change official road change publish",
      icon: Construction,
      onPress: () => router.push("/road-changes"),
    },
    {
      key: "findings",
      page: true,
      section: "Findings",
      order: 1,
      title: "Key findings",
      keywords:
        "results headline summary top road over capacity watch list lindsey",
      icon: Star,
      onPress: () => router.push("/about/findings"),
    },
    {
      key: "patterns",
      page: true,
      section: "Crashes",
      order: 3,
      title: "When and where crashes happen",
      keywords:
        "crash patterns how crashes happen when where police-recorded time hour weekday day of week month season intersection along road trend",
      icon: Clock,
      onPress: () => router.push("/about/patterns"),
    },
    {
      key: "reasons",
      page: true,
      section: "Crashes",
      order: 2,
      title: "Crash reasons",
      subtitle: "From police crash reports",
      keywords:
        "cause code reason police report factor accident why vscodebook",
      icon: ClipboardList,
      onPress: () => router.push("/about/reasons"),
    },
    {
      key: "strengths",
      page: true,
      section: "About",
      order: 2,
      title: "What’s strong / what’s missing",
      keywords: "limitations gaps",
      icon: Scale,
      onPress: () => router.push("/about/strengths"),
    },
    {
      key: "sources",
      page: true,
      section: "Data",
      order: 2,
      title: "Sources",
      keywords: "data origin city acog",
      icon: BookOpen,
      onPress: () => router.push("/about/sources"),
    },
    {
      key: "timeline",
      page: true,
      section: "About",
      order: 3,
      title: "Timeline & lessons learned",
      keywords: "history",
      icon: History,
      onPress: () => router.push("/about/timeline"),
    },
    {
      key: "watch",
      page: true,
      section: "Findings",
      order: 2,
      title: "Watch list",
      subtitle: `Roads at V/C ${formatWatchLine(effectiveWatchLine(state))} or higher`,
      keywords: `over capacity congestion watch line ${watchLineLabel}`,
      icon: TriangleAlert,
      onPress: () => router.push("/about/watch"),
    },
    {
      key: "yearly",
      page: true,
      section: "Findings",
      order: 3,
      title: "Year by year",
      subtitle: "Each count year ranked alone",
      keywords: "fy19 fy21 fy23 fy25 fy26 history trend",
      icon: CalendarRange,
      onPress: () => router.push("/about/yearly"),
    },
    {
      key: "recommendations",
      page: true,
      section: "Our ideas: improving the data",
      order: 1,
      title: "Our ideas: improving the data",
      subtitle: "Improving the data behind the lists",
      // "recommendations" stays a search word so people still find it.
      keywords: "recommendations next steps data quality recount watch line",
      icon: Lightbulb,
      onPress: () => router.push("/about/recommendations"),
    },
    {
      key: "glossary",
      page: true,
      section: "How it works",
      order: 2,
      title: "Glossary",
      // Every term name, so searching "V/C" or "LOS E" finds the Glossary.
      keywords: `definitions terms words meaning ${glossary.map((g) => g.term).join(" ")}`,
      icon: BookA,
      // From search results, the Glossary opens filtered to the same words.
      onPress: () =>
        router.push({
          pathname: "/about/glossary",
          params: query.trim() ? { q: query.trim() } : {},
        }),
    },
    {
      key: "colab",
      page: true,
      section: "Update data",
      sub: "Update",
      order: 5,
      title: colab.title,
      subtitle: "Rerun the analysis in a notebook",
      keywords: "google colab tool notebook python ipynb steps how built",
      icon: SquareTerminal,
      onPress: () => router.push("/about/colab"),
    },
    {
      key: "downloads",
      page: true,
      section: "Data",
      order: 3,
      title: "Downloads",
      keywords: "files excel xlsm csv kmz guide acog",
      icon: Download,
      onPress: () => router.push("/about/downloads"),
    },
    {
      // The way back to /landing, in the installed app too (no Back button).
      key: "landing",
      page: true,
      section: "About",
      order: 4,
      title: "Landing page (simple lists)",
      subtitle: "All 24 ward lists on one page",
      keywords: "landing simple lists 24 ward lists qr back home page website",
      icon: ListOrdered,
      onPress: () => router.push("/landing"),
    },
    {
      key: "team",
      page: true,
      section: "About",
      order: 1,
      title: "About Norman Flow",
      subtitle: "Team and version",
      keywords: "credits version mis 3213 group team email phone contact",
      icon: Info,
      onPress: () => router.push("/about/team"),
    },
    ...(installAvailable
      ? [
          {
            key: "install",
            section: "Help",
            order: 4,
            title: "Install app",
            keywords: "pwa home screen offline",
            icon: Download,
            onPress: openInstall,
          },
        ]
      : []),
    // The walkthrough with our team: shown near the top of Resources once
    // its video file is added (src/config/videos.ts), hidden until then.
    ...(teamWalkthrough
      ? [
          {
            key: "team-video",
            section: "About",
            order: 0,
            title: teamWalkthrough.title,
            keywords: "video walkthrough team watch",
            icon: Clapperboard,
            pinFirst: true,
            render: () => (
              <View key="team-video" style={{ paddingVertical: 12 }}>
                <TeamWalkthrough />
              </View>
            ),
          },
        ]
      : []),
    {
      key: "tutorial",
      page: true,
      section: "Help",
      order: 1,
      title: "Tours",
      subtitle: "Short, detailed or presentation tour",
      keywords: "tour welcome walkthrough help replay tutorial",
      icon: CirclePlay,
      onPress: () => router.push("/welcome"),
    },
    ...(cloudAvailable
      ? [
          {
            key: "account",
            page: true,
            section: "Account",
            order: 1,
            title: "Account",
            subtitle: "Username, name, email and password",
            keywords:
              "sign in sign out log in log out login logout guest account username name email password delete",
            icon: CircleUser,
            onPress: () => router.push("/account"),
          },
        ]
      : []),
    // A tour closed mid-way can pick up where it stopped.
    ...(tourResume &&
    tourStepsFor(tourResume.mode, tourAccessState(state))[tourResume.step]
      ? [
          {
            key: "resume-tour",
            section: "Help",
            order: 2,
            title: "Resume tour",
            subtitle: `${tourNames[tourResume.mode]} · step ${tourResume.step + 1} of ${tourStepsFor(tourResume.mode, tourAccessState(state)).length}`,
            keywords: "tour continue tutorial walkthrough",
            icon: Play,
            onPress: () =>
              useFlow.getState().set({ tour: tourResume, tourResume: null }),
          },
        ]
      : []),
    {
      key: "questions",
      page: true,
      section: "Help",
      order: 3,
      title: "Chatbot tips",
      keywords:
        "common questions faq chatbot ask help rankings data map using the app",
      icon: Lightbulb,
      onPress: () => router.navigate("/chat"),
      // In the Menu it's the full list; in search results, a row that opens the Chatbot.
      render: (inResults) =>
        inResults ? undefined : (
          <View
            key="questions"
            style={{
              paddingTop: 16,
              paddingBottom: 16,
              gap: 8,
              borderTopWidth: 1,
              borderColor: c.divider,
            }}
          >
            <T size={15} style={{ fontFamily: fonts.medium }}>
              Chatbot tips
            </T>
            <T muted size={12}>
              Tap a question to ask it in the Chatbot.
            </T>
            <QuestionList onAsk={askInChat} />
          </View>
        ),
    },
    {
      key: "capacity",
      section: "How it works",
      order: 3,
      title: "ACOG network capacities",
      subtitle: state.settings.capacityPreset
        ? `What-if: ${state.settings.capacityPreset.name}`
        : "Daily capacity by road type",
      keywords: "capacity table los e presets what if pdf",
      icon: Gauge,
      onPress: () => {
        setCapacityMode("view");
        setSheet("capacity");
      },
    },
    {
      key: "excel",
      page: true,
      section: "Update data",
      sub: "Update",
      order: 4,
      title: "Excel tool",
      subtitle: "Rerun the rankings in Excel",
      keywords:
        "xlsm macro workbook update rankings import spreadsheet start here ward view watch list top 20",
      icon: FileSpreadsheet,
      onPress: () => router.push("/about/excel"),
    },
    // Search only, City admins only: the admin tools that live outside the
    // Menu list (the Account page's Finalize data and Official versions, the
    // Inbox, Settings → Admin's watch line), found by any related word.
    ...(admin
      ? ([
          {
            key: "finalize",
            inSection: false,
            page: true,
            section: "Admin",
            title: "Finalize data",
            subtitle: "Publish the official rankings for everyone",
            keywords:
              "final finalize finalise finalized official publish base data new year account",
            icon: ShieldCheck,
            onPress: () => router.push("/account"),
          },
          {
            key: "official-versions",
            inSection: false,
            page: true,
            section: "Admin",
            title: "Official versions",
            subtitle: "Pick the official year for everyone",
            keywords:
              "official versions year selector revert restore base data switch everyone fy26 fy27 final finalize finalise publish",
            icon: History,
            onPress: () => router.push("/account"),
          },
          {
            key: "inbox",
            inSection: false,
            page: true,
            section: "Admin",
            title: "Inbox",
            subtitle: "Feedback sent to the City",
            keywords: "inbox feedback reports messages mail citizen",
            icon: InboxIcon,
            onPress: () => router.push("/inbox"),
          },
          {
            key: "watch-line",
            inSection: false,
            page: true,
            section: "Admin",
            title: "Watch line",
            subtitle: "Your own V/C threshold (Settings → Admin)",
            keywords: `watch line threshold v/c 0.80 0.8 ${watchLineLabel} admin settings`,
            icon: Gauge,
            onPress: () => router.push("/section/settings"),
          },
        ] satisfies MenuEntry[])
      : []),
    // Search only: the main screens people look for by name.
    {
      key: "feedback",
      inSection: false,
      page: true,
      section: "Send feedback",
      title: "Send feedback to the City",
      keywords: "pothole report problem road damage signal complaint",
      icon: MessageSquareWarning,
      onPress: () => router.push("/feedback"),
    },
    {
      key: "rankings",
      inSection: false,
      page: true,
      section: "Rankings",
      title: "Rankings",
      keywords: "ranked lists worst top roads wards v/c collisions combined",
      icon: ChartColumn,
      onPress: () => router.push("/ranks"),
    },
    {
      key: "map",
      inSection: false,
      page: true,
      section: "Map",
      title: "Map",
      keywords: "map roads wards satellite map style layers",
      icon: Globe,
      onPress: () => router.push("/search"),
    },
    {
      key: "city-map",
      section: "Data",
      order: 4,
      title: "City of Norman interactive map",
      keywords: "gis aerial website",
      icon: Globe,
      external: true,
      onPress: () => openLink(cityLinks.interactiveMap),
    },
    {
      key: "ward-map",
      section: "Data",
      order: 5,
      title: "City Council ward map",
      keywords: "council wards boundaries website",
      icon: MapIcon,
      external: true,
      onPress: () => openLink(cityLinks.wardMap),
    },
  ];
  // Admin-only pages (Update data, the Excel tool and Colab, Downloads of the
  // raw files, the Timeline): hidden from the Menu and its search for
  // everyone else.
  // Road changes (Data): for signed-in people's what-ifs, and for anyone who
  // already made a change on this device (so they can undo it).
  const roadChangesShown =
    Boolean(state.cloudUser) ||
    Object.keys(state.settings.roadChanges ?? {}).length > 0;
  const entries = (
    admin
      ? allEntries
      : allEntries.filter(
          (e) => !adminOnlyEntries.has(e.key) && e.section !== "Update data",
        )
  ).filter((e) => e.key !== "road-changes" || roadChangesShown);
  const searching = query.trim().length > 0;
  // The best 3 matches by meaning (synonyms, typos and what people mean),
  // each with a one-line reason.
  const hits = searching ? searchMenu(entries, query, 3) : [];
  const results = hits.map((h) => h.item);
  // "Did you mean…?": menu items whose title is close to what was typed
  // ("glosary" → Glossary), leaving out ones already in the results.
  const suggestions = searching
    ? didYouMean(
        query,
        [...new Set(entries.map((e) => e.title))].filter(
          (t) => !results.some((r) => r.title === t),
        ),
        3,
      )
    : [];
  // Items inside each section run A–Z (a pinned item first), so new items
  // fall into place automatically. Settings uses a fixed order: Appearance
  // first.
  const sectionEntries = (section: string) =>
    entries
      .filter((e) => e.section === section && e.inSection !== false)
      .sort(
        (a, b) =>
          Number(Boolean(b.pinFirst)) - Number(Boolean(a.pinFirst)) ||
          Number(Boolean(a.pinLast)) - Number(Boolean(b.pinLast)) ||
          (a.order ?? 0) - (b.order ?? 0) ||
          a.title.localeCompare(b.title, "en", { numeric: true }),
      );
  /**
   * Settings rows, with the tour's two highlights: the Appearance controls
   * (app color, font, text size), and Dark mode, Bold text and Colorblind.
   */
  function settingsRows(items: MenuEntry[]) {
    // Rows the tour highlights together: Dark mode, Bold text and
    // Colorblind; and For you with Reset appearance.
    const groups = [
      {
        id: "settings-display",
        keys: ["dark", "bold-text", "colorblind"],
        target: displayTarget,
      },
      {
        id: "settings-more",
        keys: ["for-you", "reset-appearance"],
        target: settingsMoreTarget,
      },
    ];
    const groupOf = (key?: string) =>
      groups.find((g) => key && g.keys.includes(key));
    const out: ReactNode[] = [];
    let group: ReactNode[] = [];
    items.forEach((e, i) => {
      const row = renderEntry(e, false, i === 0);
      const g = groupOf(e.key);
      if (g) {
        group.push(row);
        const next = items[i + 1];
        if (groupOf(next?.key) !== g) {
          out.push(
            <View key={`${g.id}-${i}`} {...g.target}>
              {group}
            </View>,
          );
          group = [];
        }
      } else if (e.key === "appearance")
        out.push(
          <View key={e.key} {...appearanceTarget}>
            {row}
          </View>,
        );
      else out.push(row);
    });
    return out;
  }

  function renderEntry(entry: MenuEntry, inResults = false, first = false) {
    const custom = entry.render?.(inResults);
    // Keyed, since rows are rendered from lists.
    if (custom) return <Fragment key={entry.key}>{custom}</Fragment>;
    return (
      <MenuRow
        key={entry.key}
        first={first}
        icon={entry.icon}
        title={entry.title}
        subtitle={entry.subtitle}
        trailing={entry.trailing}
        external={entry.external}
        danger={entry.danger}
        page={entry.page}
        onPress={entry.onPress}
      />
    );
  }
  const sheets = (
    <>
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
              title="Lane and road type changes"
              body="Lane overrides moved to Road changes: change a road’s type (and lanes) from its road page, a ranking row or the map card. Earlier lane overrides were moved there, so nothing was lost."
            />
            <Button
              outline
              icon={Construction}
              label="Open Road changes"
              onPress={() => {
                setSheet("");
                router.push("/road-changes");
              }}
            />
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
      {restore.dialog}
    </>
  );
  // A group's items, in its fixed order (Update data: one of its three groups).
  const groupItems = (section: string, sub?: string) =>
    sectionEntries(section).filter((e) => !sub || e.sub === sub);
  const statusLine = Boolean(status || state.persistenceError) && (
    <T size={12} accessibilityLiveRegion="polite">
      {status || `Could not save device data: ${state.persistenceError}`}
    </T>
  );
  const groupDef = group ? menuGroup(group) : undefined;

  if (group && groupDef)
    return (
      <View style={{ flex: 1 }}>
        <InfoPage back title={groupDef.title} scrollRef={scroll}>
          {group === "update" ? (
            <>
              {/* The one-line status of the rankings in use. */}
              <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                <ShieldCheck size={16} strokeWidth={2} color={c.muted} />
                <T muted size={13} style={{ flex: 1 }}>
                  {`Current rankings · ${currentDataLabel(state.files)}`}
                </T>
              </Row>
              {updateGroups.map((sub) => (
                <View
                  key={sub}
                  style={{ gap: 8 }}
                  {...(sub === "Saved versions" ? savedTarget : {})}
                >
                  <GroupHeading>{sub}</GroupHeading>
                  <MenuList desktop={desktop}>
                    {(() => {
                      const items = groupItems("Update data", sub);
                      const row = (e: MenuEntry, i: number) =>
                        // The tour points at the Restore row itself.
                        e.key === "restore" ? (
                          <View key={e.key} {...restoreTarget}>
                            {renderEntry(e, false, i === 0)}
                          </View>
                        ) : (
                          renderEntry(e, false, i === 0)
                        );
                      if (sub !== "Update") return items.map(row);
                      // The tours point at Add new data and Fix file format
                      // one at a time (the whole group is too tall to show
                      // beside the card).
                      return (
                        <>
                          <View {...updateTarget}>{items.slice(0, 1).map(row)}</View>
                          <View {...fixFormatTarget}>
                            {items.slice(1, 2).map((e) => row(e, 1))}
                          </View>
                          {/* Data files, What changed, Analysis settings,
                              Compare versions, Excel tool, Colab. */}
                          <View {...updateToolsTarget}>
                            {items.slice(2).map((e, i) => row(e, i + 2))}
                          </View>
                        </>
                      );
                    })()}
                  </MenuList>
                </View>
              ))}
            </>
          ) : (
            <View style={{ gap: 12 }}>
              {/* How it works: which years the counts and crashes cover. */}
              {group === "how-it-works" && <DataYearsLine />}
              <View {...(group === "settings" ? {} : groupListTarget)}>
                <MenuList desktop={desktop}>
                  {group === "settings"
                    ? settingsRows(groupItems(groupDef.title))
                    : groupItems(groupDef.title).map((e, i) =>
                        renderEntry(e, false, i === 0),
                      )}
                </MenuList>
              </View>
            </View>
          )}
          {statusLine}
        </InfoPage>
        {sheets}
      </View>
    );

  const openGroup = (g: (typeof menuGroups)[number]) =>
    router.push(
      g.href ?? { pathname: "/section/[group]", params: { group: g.id } },
    );
  const searchBox = (
    <View {...searchTarget}>
      <Input
        search
        placeholder="Search the menu"
        accessibilityLabel="Search the menu"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        autoCorrect={false}
        style={desktop ? { maxWidth: 520 } : undefined}
      />
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      {/* Phones: the header and the search box stay at the top; only the
          Menu below them scrolls (like the Chatbot). */}
      {!desktop && (
        <>
          <HeaderBand bleed={0} top={0} style={{ paddingBottom: 0 }}>
            <Row
              style={{
                paddingHorizontal: 16,
                paddingTop: 16,
                paddingBottom: 18,
              }}
            >
              <T heading size={30} style={{ flex: 1 }}>
                Menu
              </T>
              <HeaderButtons />
            </Row>
          </HeaderBand>
          <View
            style={{
              paddingHorizontal: 16,
              paddingTop: 16,
              paddingBottom: 8,
              backgroundColor: c.background,
            }}
          >
            {searchBox}
          </View>
        </>
      )}
      <Screen scrollRef={scroll} style={{ gap: 24 }}>
        {desktop ? (
          <Row style={{ paddingVertical: 6 }}>
            <T heading size={34}>
              Menu
            </T>
            <Row style={{ gap: 12 }}>
              {/* Updating the data is for City admins only. */}
              {admin && (
                <Button
                  icon={Upload}
                  label="Add new data & re-rank"
                  onPress={() => router.push("/import")}
                />
              )}
              <HeaderButtons onHeader={false} />
            </Row>
          </Row>
        ) : null}
        <FocusFade style={{ gap: 24 }}>
          {desktop && searchBox}

          {searching ? (
            <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
              {suggestions.length > 0 && (
                <View
                  accessibilityLabel="Did you mean"
                  style={{ gap: 8, marginBottom: 8 }}
                >
                  <T heading size={16}>
                    Did you mean…?
                  </T>
                  <View
                    style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                  >
                    {suggestions.map((title) => (
                      <Pressable
                        key={title}
                        accessibilityRole="button"
                        accessibilityLabel={`Did you mean ${title}? Search for it`}
                        onPress={() => setQuery(title)}
                        style={({ pressed }) => ({
                          minHeight: 44,
                          paddingHorizontal: 14,
                          borderRadius: 999,
                          justifyContent: "center",
                          backgroundColor: c.tileTint,
                          opacity: pressed ? 0.7 : 1,
                        })}
                      >
                        <T
                          size={14}
                          style={{
                            fontFamily: fonts.bold,
                            color: c.onTileTint,
                          }}
                        >
                          {title}
                        </T>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              <T muted size={12}>
                {results.length
                  ? `${results.length} result${results.length === 1 ? "" : "s"}`
                  : !admin && isAdminWord(query)
                    ? adminOnlyNote
                    : suggestions.length
                      ? `Nothing in the menu matches “${query.trim()}” exactly.`
                      : `Nothing in the menu matches “${query.trim()}”. Try a shorter word, like “data”, “map” or “ward”.`}
              </T>
              {results.map((entry, i) => (
                <View key={entry.key}>
                  {(i === 0 || results[i - 1].section !== entry.section) && (
                    <T
                      muted
                      size={11}
                      style={{
                        fontFamily: fonts.bold,
                        letterSpacing: 0.4,
                        marginTop: i ? 14 : 6,
                        marginBottom: 2,
                      }}
                    >
                      {entry.section}
                    </T>
                  )}
                  {renderEntry(entry, true)}
                  <T
                    muted
                    size={12}
                    testID={`menu-hit-reason-${entry.key}`}
                    style={{ paddingLeft: 36, paddingBottom: 6 }}
                  >
                    {hits[i]?.reason}
                  </T>
                </View>
              ))}
            </View>
          ) : (
            <>
              {/* Quick tiles: Dark mode and Tours, side by side. */}
              <View
                {...tilesTarget}
                style={{ flexDirection: "row", gap: 12, alignItems: "stretch" }}
              >
                <View style={{ flex: 1 }}>
                  <QuickTile
                    icon={Moon}
                    label="Dark mode"
                    state={state.dark ? "On" : "Off"}
                    checked={state.dark}
                    onPress={() => state.set({ dark: !state.dark })}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <QuickTile
                    icon={CirclePlay}
                    label="Tours"
                    state={
                      tourResume &&
                      tourStepsFor(tourResume.mode, tourAccessState(state))[
                        tourResume.step
                      ]
                        ? "Resume or start"
                        : "Choose a tour"
                    }
                    onPress={() => router.push("/welcome")}
                  />
                </View>
              </View>

              {/* Who's signed in; opens Account. Without sign-in (not set up,
                  or still checking) it's a plain "Using as a guest" line, and
                  it's what the tour's Account step highlights then, since the
                  Account row isn't in the list. */}
              {cloudAvailable ? (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => router.push("/account")}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    marginTop: -8,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <CircleUser size={18} strokeWidth={2} color={c.muted} />
                  <T size={13} muted style={{ flex: 1 }}>
                    {user ? (
                      <>
                        {"Signed in as "}
                        <T size={13} style={{ fontFamily: fonts.bold }}>
                          {user.username ?? user.email}
                        </T>
                      </>
                    ) : (
                      <>
                        {"Using as a guest · "}
                        <T
                          size={13}
                          style={{
                            fontFamily: fonts.bold,
                            color: c.primaryText,
                          }}
                        >
                          Sign in
                        </T>
                      </>
                    )}
                  </T>
                  <ChevronRight size={16} color={c.muted} />
                </Pressable>
              ) : (
                <View
                  {...accountTarget}
                  testID="menu-guest-line"
                  style={{
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    marginTop: -8,
                  }}
                >
                  <CircleUser size={18} strokeWidth={2} color={c.muted} />
                  <T size={13} muted style={{ flex: 1 }}>
                    Using as a guest
                  </T>
                </View>
              )}

              {/* One list: each row opens its own page. */}
              <View {...listTarget}>
                <MenuList desktop={desktop}>
                  {menuGroups
                    .filter((g) => g.id !== "account" || cloudAvailable)
                    // Always listed: the feedback page says when sending
                    // isn't set up (and the tour's step 12 always has it).
                    .filter(
                      (g) =>
                        g.id !== "reports" ||
                        (cloudAvailable && (!!user || sentReportCount > 0)),
                    )
                    // The inbox is for City admins only (hidden for everyone else).
                    .filter((g) => !g.adminOnly || admin)
                    .map((g, i) => (
                      <View
                        key={g.id}
                        {...(g.id === "update"
                          ? dataTarget
                          : g.id === "data"
                            ? resourcesTarget
                            : g.id === "help"
                              ? helpTarget
                              : g.id === "feedback"
                                ? feedbackTarget
                                : g.id === "inbox"
                                  ? inboxTarget
                                  : g.id === "account"
                                    ? accountTarget
                                    : {})}
                      >
                        <MenuRow
                          first={i === 0}
                          icon={groupIcons[g.id]}
                          title={g.title}
                          subtitle={g.summary}
                          page
                          onPress={() => openGroup(g)}
                          trailing={
                            g.id === "inbox" && inboxUnread > 0 ? (
                              <CountBadge
                                count={inboxUnread}
                                label={`${inboxUnread} unread`}
                              />
                            ) : undefined
                          }
                        />
                      </View>
                    ))}
                </MenuList>
              </View>

              {/* Sign out (signed in) or Sign in (guests). */}
              {cloudAvailable &&
                (user ? (
                  <CriticalButton
                    icon={LogOut}
                    label="Sign out"
                    onPress={signOutConfirm.ask}
                  />
                ) : (
                  <Button
                    accent
                    icon={LogIn}
                    label="Sign in"
                    onPress={() => setSigningIn(true)}
                    style={{ alignSelf: "center", paddingHorizontal: 28 }}
                  />
                ))}
            </>
          )}

          {statusLine}

          {/* Credits footer: two centered lines. */}
          <View style={{ paddingTop: 8, gap: 2 }}>
            {creditsLines.map((line) => (
              <T key={line} muted size={12} style={{ textAlign: "center" }}>
                {line}
              </T>
            ))}
          </View>
        </FocusFade>
      </Screen>
      {sheets}
      <AccountSheet
        visible={signingIn}
        onClose={() => setSigningIn(false)}
        onDone={setStatus}
      />
      {signOutConfirm.dialog}
    </View>
  );
}

/** The Menu's quick tiles: icon, label and the current state underneath. */
function QuickTile({
  icon: Icon,
  label,
  state,
  checked,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  state: string;
  /** Dark mode is a switch; Tours opens a page. */
  checked?: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  const on = checked === true;
  return (
    <Pressable
      accessibilityRole={checked === undefined ? "button" : "switch"}
      accessibilityState={checked === undefined ? undefined : { checked }}
      {...(checked === undefined
        ? {}
        : ({ "aria-checked": checked } as object))}
      accessibilityLabel={nativeLabel(`${label}, ${state}`)}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 96,
        padding: 14,
        gap: 6,
        borderRadius: boxRadius,
        borderWidth: 1,
        borderColor: on ? c.primaryOutline : c.divider,
        backgroundColor: on ? c.primaryTint : c.surface,
        boxShadow: c.cardShadow,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Icon size={22} strokeWidth={2} color={on ? c.primaryText : c.ink} />
      <T size={14} style={{ fontFamily: fonts.bold, color: c.ink }}>
        {label}
      </T>
      <T size={12} muted>
        {state}
      </T>
    </Pressable>
  );
}

/** A small gray heading above a group of rows (Update data page). */
function GroupHeading({ children }: { children: string }) {
  return (
    <T
      muted
      size={13}
      accessibilityRole="header"
      style={{ fontFamily: fonts.bold, paddingHorizontal: 0 }}
    >
      {children}
    </T>
  );
}

/**
 * A white list of rows: edge to edge on phones (dividers above and below),
 * one rounded card on desktop. Rows keep 16px inside.
 */
function MenuList({
  desktop,
  children,
}: {
  desktop: boolean;
  children: ReactNode;
}) {
  const c = useTheme();
  return (
    <View
      style={[
        { backgroundColor: c.surface, paddingHorizontal: 16 },
        desktop
          ? {
              borderRadius: boxRadius,
              borderWidth: 1,
              borderColor: c.divider,
              boxShadow: c.cardShadow,
              overflow: "hidden",
            }
          : {
              marginHorizontal: -16,
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: c.divider,
            },
      ]}
    >
      {children}
    </View>
  );
}

const groupIcons: Record<MenuGroupId, LucideIcon> = {
  inbox: InboxIcon,
  findings: Star,
  "how-it-works": Calculator,
  crashes: TriangleAlert,
  data: Database,
  update: FolderOpen,
  recommendations: Lightbulb,
  feedback: MessageSquareWarning,
  reports: FileClock,
  settings: SettingsIcon,
  help: CirclePlay,
  about: Info,
  account: CircleUser,
};

/**
 * Settings → Admin (City admins only). Admins have exactly two extra powers:
 * their own watch line (here and on the Watch list page) and the feedback
 * Inbox (in the Menu). Roles are set only in the Supabase dashboard.
 */
function AdminGroup() {
  const c = useTheme();
  const target = useTourTarget("settings-admin");
  const watchTarget = useTourTarget("watch-line-settings");
  return (
    <View
      {...target}
      style={{
        paddingVertical: 12,
        gap: 10,
        borderTopWidth: 1,
        borderColor: c.divider,
      }}
    >
      <T heading size={17} accessibilityRole="header">
        Admin
      </T>
      <T muted size={13}>
        City of Norman admin settings.
      </T>
      <View {...watchTarget}>
        <WatchLineControl />
      </View>
      <DemoResetButton />
    </View>
  );
}

/** Demo reset: clears this device back to a fresh start, after a confirm. */
function DemoResetButton() {
  const c = useTheme();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <View testID="demo-reset" style={{ gap: 8, paddingTop: 8 }}>
      <T size={15} style={{ fontFamily: fonts.bold }}>
        Demo reset
      </T>
      <T muted size={13}>
        Clears uploads, Compare versions, tour progress, pins and settings on
        this device only.
      </T>
      <Button
        label="Demo reset"
        icon={RotateCcw}
        outline
        danger
        onPress={() => {
          setDone(false);
          setAsking(true);
        }}
      />
      {done && (
        <T size={13} testID="demo-reset-done" style={{ color: c.successText }}>
          {dialogs.demoReset.done}
        </T>
      )}
      <ConfirmDialog
        visible={asking}
        title={dialogs.demoReset.title}
        body={dialogs.demoReset.body}
        onDismiss={() => setAsking(false)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setAsking(false) },
          {
            label: dialogs.demoReset.confirm,
            tone: "destructive",
            onPress: () => {
              setAsking(false);
              demoReset();
              setDone(true);
            },
          },
        ]}
      />
    </View>
  );
}

/** The inbox's unread count: a small pill, then the page chevron. */
function CountBadge({ count, label }: { count: number; label: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View
        accessibilityLabel={label}
        style={{
          minWidth: 26,
          height: 22,
          paddingHorizontal: 7,
          borderRadius: 11,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.primary,
        }}
      >
        <T size={12} style={{ color: c.onPrimary, fontFamily: fonts.bold }}>
          {count > 99 ? "99+" : String(count)}
        </T>
      </View>
      <ChevronRight size={18} color={c.muted} />
    </View>
  );
}

/**
 * Saved versions on this device: save the current rankings under a name,
 * open a downloaded .json file (through the import preview), and load,
 * rename, delete (after a confirm) or download each saved version.
 */
function SavedVersionsPanel() {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  // Signed in: the account's versions; signed out: this device's.
  const versions = useFlow((s) =>
    s.cloudUser ? s.cloudVersions : s.savedVersions,
  );
  const activeId = useFlow((s) => s.activeVersionId);
  const [busy, setBusy] = useState(false);
  const [naming, setNaming] = useState<{
    mode: "save" | "rename";
    id?: string;
    value: string;
  } | null>(null);
  const [deleting, setDeleting] = useState<SavedVersion | null>(null);
  const [message, setMessage] = useState("");
  const name = cleanVersionName(naming?.value ?? "");
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  function submitName() {
    if (!naming || !name) return;
    const state = useFlow.getState();
    const current = naming;
    setNaming(null);
    if (user)
      void run(async () => {
        if (current.mode === "save") {
          await saveToCloud(name);
          setMessage(`Saved “${name}” to your account.`);
        } else if (current.id) {
          await renameInCloud(current.id, name);
          setMessage(`Renamed to “${name}”.`);
        }
      });
    else if (current.mode === "save") {
      state.saveVersion(name);
      setMessage(`Saved “${name}” on this device.`);
    } else if (current.id) {
      state.renameVersion(current.id, name);
      setMessage(`Renamed to “${name}”.`);
    }
  }
  async function downloadVersion(v: SavedVersion) {
    try {
      await download(versionToFile(v), versionFileName(v.name), {
        mimeType: "application/json",
        UTI: "public.json",
      });
      setMessage(`Downloaded “${v.name}”.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <View key="versions">
      {!user && (
        <View style={{ paddingTop: 12 }}>
          <GuestNotice />
        </View>
      )}
      <MenuRow
        first={Boolean(user)}
        icon={Save}
        title="Save current rankings"
        subtitle={
          user
            ? "Name it and save it to your account"
            : "Name it and keep a copy on this device"
        }
        onPress={() => setNaming({ mode: "save", value: "" })}
      />
      <MenuRow
        icon={FileUp}
        title="Open a saved file"
        subtitle="Load a .json file you downloaded, with a preview first"
        onPress={() => router.push("/import")}
      />
      <View
        style={{
          borderTopWidth: 1,
          borderColor: c.divider,
          paddingVertical: 12,
          gap: 10,
        }}
      >
        {versions.length === 0 ? (
          <T muted size={13}>
            No saved versions yet
          </T>
        ) : (
          versions.map((v) => {
            const loaded = v.id === activeId;
            return (
              <View
                key={v.id}
                style={{
                  gap: 8,
                  padding: 12,
                  borderRadius: 16,
                  borderWidth: loaded ? 2 : 1,
                  borderColor: loaded ? c.primaryOutline : c.border,
                  backgroundColor: c.dataSurface,
                }}
              >
                <Row style={{ alignItems: "flex-start" }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} style={{ fontFamily: fonts.bold }}>
                      {v.name}
                    </T>
                    <T muted size={12}>
                      Saved {formatSavedAt(v.savedAt)}
                    </T>
                  </View>
                  {loaded && (
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: c.primary,
                      }}
                    >
                      <T
                        size={11}
                        style={{ fontFamily: fonts.bold, color: c.onPrimary }}
                      >
                        Loaded
                      </T>
                    </View>
                  )}
                </Row>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  <VersionAction
                    icon={FolderOpen}
                    label="Load"
                    hint={`Load ${v.name}`}
                    onPress={() => {
                      try {
                        useFlow.getState().loadVersion(v.id);
                        setMessage(`Loaded “${v.name}”.`);
                      } catch (e) {
                        setMessage(e instanceof Error ? e.message : String(e));
                      }
                    }}
                  />
                  <VersionAction
                    icon={Pencil}
                    label="Rename"
                    hint={`Rename ${v.name}`}
                    onPress={() =>
                      setNaming({ mode: "rename", id: v.id, value: v.name })
                    }
                  />
                  <VersionAction
                    icon={Download}
                    label="Download"
                    hint={`Download ${v.name} as a .json file`}
                    onPress={() => downloadVersion(v)}
                  />
                  <VersionAction
                    icon={Trash2}
                    label="Delete"
                    hint={`Delete ${v.name}`}
                    danger
                    onPress={() => setDeleting(v)}
                  />
                </View>
              </View>
            );
          })
        )}
        {busy && (
          <T muted size={12}>
            Working…
          </T>
        )}
        {!!message && (
          <T size={12} accessibilityLiveRegion="polite">
            {message}
          </T>
        )}
      </View>
      <Sheet
        title={
          naming?.mode === "rename" ? "Rename version" : "Save current rankings"
        }
        visible={naming !== null}
        onClose={() => setNaming(null)}
      >
        <T muted size={13}>
          {naming?.mode === "rename"
            ? "Give this saved version a new name."
            : "Saves the rankings on screen, with today’s date, on this device only."}
        </T>
        <Input
          autoFocus
          placeholder="Name, e.g. FY27 draft"
          accessibilityLabel="Version name"
          value={naming?.value ?? ""}
          onChangeText={(value) => naming && setNaming({ ...naming, value })}
          onSubmitEditing={submitName}
          returnKeyType="done"
          maxLength={60}
        />
        <Button
          label={naming?.mode === "rename" ? "Rename" : "Save"}
          disabled={!name}
          onPress={submitName}
        />
      </Sheet>
      <ConfirmDialog
        visible={deleting !== null}
        title="Delete this saved version?"
        body={`“${deleting?.name ?? ""}” will be removed from ${user ? "your account on every device" : "this device"}. The rankings on screen don’t change. Download it first if you want to keep a copy.`}
        onDismiss={() => setDeleting(null)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setDeleting(null) },
          {
            label: "Delete",
            tone: "destructive",
            onPress: () => {
              const target = deleting;
              setDeleting(null);
              if (!target) return;
              if (user)
                void run(async () => {
                  await deleteFromCloud(target.id);
                  setMessage(`Deleted “${target.name}” from your account.`);
                });
              else {
                useFlow.getState().deleteVersion(target.id);
                setMessage(`Deleted “${target.name}”.`);
              }
            },
          },
        ]}
      />
    </View>
  );
}

function VersionAction({
  icon: Icon,
  label,
  hint,
  onPress,
  danger = false,
}: {
  icon: LucideIcon;
  label: string;
  hint: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const c = useTheme();
  const color = danger ? c.dangerText : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: danger ? c.dangerText : c.border,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon size={15} color={color} />
      <T size={13} style={{ fontFamily: fonts.bold, color }}>
        {label}
      </T>
    </Pressable>
  );
}

/** App color swatches (replaces only `primary`). */
function AppColorRow() {
  const c = useTheme();
  const primary = useFlow((s) => s.primary);
  return (
    <View
      style={{
        paddingVertical: 12,
        gap: 10,
        borderTopWidth: 1,
        borderColor: c.divider,
      }}
    >
      <Row style={{ justifyContent: "flex-start", gap: 12 }}>
        <Palette size={20} strokeWidth={2} color={c.ink} />
        <View style={{ flex: 1 }}>
          <T size={14} style={{ fontFamily: fonts.bold }}>
            App color
          </T>
          <T muted size={12}>
            Header, buttons, selected tabs and chips, and switches. Map and data
            colors stay the same.
          </T>
        </View>
      </Row>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="App color"
        style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4 }}
      >
        {appColors.map(([name, color]) => {
          const active = primary.toLowerCase() === color.toLowerCase();
          return (
            <Pressable
              key={color}
              accessibilityLabel={`${name} app color`}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, checked: active }}
              aria-checked={active}
              onPress={() => useFlow.getState().set({ primary: color })}
              style={{ width: 62, minHeight: 64, alignItems: "center", gap: 3 }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  padding: 3,
                  borderWidth: 2,
                  borderColor: active ? c.ink : "transparent",
                }}
              >
                <View
                  style={{
                    flex: 1,
                    borderRadius: 15,
                    backgroundColor: color,
                    // White and near-black swatches need an edge to show.
                    borderWidth: 1,
                    borderColor: c.border,
                  }}
                />
              </View>
              <T
                size={11}
                style={{
                  fontFamily: active ? fonts.bold : fonts.medium,
                  color: active ? c.ink : c.muted,
                }}
              >
                {name}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A small live preview of the chosen app color at the top of Appearance. */
function AppearancePreview() {
  const c = useTheme();
  const primary = useFlow((s) => s.primary);
  const name =
    appColors.find(
      ([, color]) => color.toLowerCase() === primary.toLowerCase(),
    )?.[0] ?? "Custom";
  return (
    <View
      accessible
      accessibilityLabel={`Preview of the ${name} app color`}
      style={{
        marginVertical: 12,
        borderRadius: 18,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.background,
      }}
    >
      <View
        style={{
          backgroundColor: c.header,
          borderBottomWidth: c.headerStripWidth,
          borderColor: c.headerStrip,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
      >
        <T heading size={18} style={{ color: c.onHeader }}>
          Norman Flow
        </T>
        <T size={12} style={{ color: c.onHeaderMuted }}>
          {name} app color
        </T>
      </View>
      <View style={{ padding: 14, gap: 10 }}>
        <Row style={{ justifyContent: "flex-start", gap: 6 }}>
          {["Collisions", "V/C", "Combined"].map((label, i) => (
            <View
              key={label}
              style={{
                paddingHorizontal: 12,
                minHeight: 30,
                justifyContent: "center",
                borderRadius: 999,
                borderWidth: 1,
                borderColor: i === 0 ? c.primaryOutline : c.controlsBorder,
                backgroundColor: i === 0 ? c.primary : c.surface,
              }}
            >
              <T
                size={12}
                style={{
                  fontFamily: fonts.bold,
                  color: i === 0 ? c.onPrimary : c.muted,
                }}
              >
                {label}
              </T>
            </View>
          ))}
        </Row>
        <Row style={{ justifyContent: "space-between" }}>
          <View
            style={{
              paddingHorizontal: 16,
              minHeight: 36,
              borderRadius: 999,
              justifyContent: "center",
              backgroundColor: c.primary,
            }}
          >
            <T size={13} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
              Primary button
            </T>
          </View>
          <View
            style={{
              width: 44,
              height: 26,
              borderRadius: 13,
              padding: 3,
              alignItems: "flex-end",
              backgroundColor: c.primary,
            }}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: toggleThumb(c.primary),
              }}
            />
          </View>
        </Row>
      </View>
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
  danger = false,
  page = false,
  first = false,
}: {
  /** The first row in its list: no divider above. */
  first?: boolean;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  external?: boolean;
  /** Opens a new page: shows a chevron. */
  page?: boolean;
  /** Reset/warning action: red icon and title; the subtitle stays muted. */
  danger?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? (external ? "link" : "button") : undefined}
      accessibilityLabel={nativeLabel(
        subtitle ? `${title}, ${subtitle}` : title,
      )}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        paddingVertical: 10,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {/* A thin divider above each row, inset to line up with the text. */}
      {!first && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 36,
            right: 0,
            height: 1,
            backgroundColor: c.divider,
          }}
        />
      )}
      {/* A plain 20px icon in the text color (no tinted tile). */}
      <Icon size={20} strokeWidth={2} color={danger ? c.dangerText : c.ink} />
      <View style={{ flex: 1 }}>
        <T
          size={15}
          style={{
            fontFamily: fonts.medium,
            ...(danger ? { color: c.dangerText } : {}),
          }}
        >
          {title}
        </T>
        {!!subtitle && (
          <T muted size={12}>
            {subtitle}
          </T>
        )}
      </View>
      {trailing ??
        (external ? (
          <ExternalLink size={17} color={c.muted} />
        ) : page ? (
          <ChevronRight size={18} color={c.muted} />
        ) : null)}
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

type DropdownKind = "color" | "font" | "size";
const dropdownTitles: Record<DropdownKind, string> = {
  color: "App color",
  font: "Font",
  size: "Text size",
};

/** Settings → Appearance: App color, Font and Text size dropdowns. */
function AppearanceGroup() {
  const c = useTheme();
  return (
    <View
      style={{
        paddingVertical: 12,
        gap: 4,
        borderTopWidth: 1,
        borderColor: c.divider,
      }}
    >
      <T heading size={17} accessibilityRole="header">
        Appearance
      </T>
      <SettingDropdown kind="color" />
      <SettingDropdown kind="font" />
      <SettingDropdown kind="size" />
    </View>
  );
}

/**
 * One Appearance setting as a dropdown row (name, current value, ▾). It opens
 * a sheet with a live preview and the choices.
 */
function SettingDropdown({ kind }: { kind: DropdownKind }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const primary = useFlow((s) => s.primary);
  const font = useFlow((s) => s.font);
  const textSize = useFlow((s) => s.textSize);
  const value =
    kind === "color"
      ? (appColors.find(
          ([, color]) => color.toLowerCase() === primary.toLowerCase(),
        )?.[0] ?? "Custom")
      : kind === "font"
        ? (fontChoices.find((f) => f.id === font)?.label ?? "Default")
        : textSize
          ? (textSizes.find((t) => t.id === textSize)?.label ?? "Default")
          : "Device setting";
  const title = dropdownTitles[kind];
  const Icon =
    kind === "color" ? Palette : kind === "font" ? CaseSensitive : Type;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nativeLabel(`${title}: ${value}`)}
        accessibilityHint="Opens the choices"
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon size={20} strokeWidth={2} color={c.ink} />
        <T size={14} style={{ flex: 1, fontFamily: fonts.bold }}>
          {title}
        </T>
        <View
          style={{
            minHeight: 40,
            paddingHorizontal: 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: c.inputBorder,
            backgroundColor: c.surface,
          }}
        >
          <T size={13} style={{ fontFamily: fonts.medium }}>
            {value}
          </T>
          <ChevronDown size={16} color={c.muted} />
        </View>
      </Pressable>
      <Sheet title={title} visible={open} onClose={() => setOpen(false)}>
        {kind === "color" ? (
          <>
            <AppearancePreview />
            <AppColorRow />
          </>
        ) : (
          <>
            <VisionPreview />
            {kind === "font" ? <FontOptions /> : <TextSizeOptions />}
          </>
        )}
        <Button label="Done" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
