// Demo reset (admins, Menu → Settings → Admin): puts this device back to a
// fresh start between presentations. It clears uploads (back to the bundled
// FY26 data, with no undo copy), Compare versions, tour progress, Home pins
// and recently viewed, and the appearance, map and list settings.
//
// This device only: nothing is sent to the account. Pins are cleared the
// same way as when switching accounts (not saved to the account), and the
// account's own preferences (ward, map ward styles, the admin watch line)
// are only ever saved by the controls themselves, so they stay as they are
// on the account and come back at the next sign-in. Saved versions, sign-in,
// sent feedback and the remembered accounts are kept.
import {
  defaultMapLayerOrder,
  defaultMapLayersVisible,
  normalizeLayerStyles,
} from "../analysis/mapLayers";
import { useFlow } from "../store/useFlow";
import { defaultPrimary } from "../theme/palette";
import { clearForAccountSwitch } from "./cloud/homePrefs";
import { stopComparing } from "./compareVersions";

export function demoReset() {
  // Compare versions off first, so the real results are the ones reset.
  stopComparing();
  useFlow.getState().restoreOfficial();
  clearForAccountSwitch();
  useFlow.setState({
    // Uploads: no undo copy, arrows or What changed left from them.
    previous: null,
    rankMovesFrom: null,
    hideRankMoves: false,
    lastChange: null,
    changeOpen: false,
    dataEvent: null,
    activeVersionId: null,
    compareMode: false,
    compareView: null,
    compareStash: null,
    // Tour progress.
    tour: null,
    tourResume: null,
    tourPaused: null,
    // Appearance.
    dark: false,
    colorblindMode: false,
    primary: defaultPrimary,
    textSize: null,
    font: "default",
    boldText: false,
    // Map.
    mapLayerOrder: [...defaultMapLayerOrder],
    mapLayersVisible: { ...defaultMapLayersVisible },
    mapLayerStyles: normalizeLayerStyles(undefined),
    wardOverrides: {},
    mapWardNames: true,
    mapWardFills: true,
    basemap: "map",
    basemapLabels: true,
    mapScopeWard: 1,
    mapCrashYear: undefined,
    selected: null,
    mapPanelCollapsed: false,
    // Lists and layout.
    ward: 1,
    rankKind: "collisions",
    rankCitywide: false,
    showStatusLabels: true,
    collapsed: {},
    sidebarCollapsed: false,
    recentRoads: [],
    rankFocus: null,
    guestNoticeDismissed: false,
  });
}
