// Actions for Home's "For you" section. They change the store; the store
// saves on the device, and src/services/cloud/homePrefs.ts copies the change
// to the account when signed in.
import { router } from "expo-router";
import {
  addPin,
  type HomePin,
  isPinned,
  movePin,
  noteRecent,
  removePin,
} from "../analysis/homePrefs";
import { useFlow } from "../store/useFlow";

export const pinsFullMessage =
  "You can pin up to 6. Remove one with Edit pins on Home to make room.";

/** Pins or unpins; returns false when six are already pinned. */
export function togglePin(pin: HomePin) {
  const pins = useFlow.getState().homePins;
  if (isPinned(pins, pin)) {
    useFlow.setState({ homePins: removePin(pins, pin) });
    return true;
  }
  const next = addPin(pins, pin);
  if (!next) return false;
  useFlow.setState({ homePins: next });
  return true;
}

export const unpin = (pin: HomePin) =>
  useFlow.setState({ homePins: removePin(useFlow.getState().homePins, pin) });

export const movePinAt = (index: number, by: -1 | 1) =>
  useFlow.setState({
    homePins: movePin(useFlow.getState().homePins, index, by),
  });

/** A road page was opened: it goes first in recently viewed. */
export function noteRoadPage(id: string) {
  const recent = useFlow.getState().recentViews;
  if (recent[0] === id) return;
  useFlow.setState({ recentViews: noteRecent(recent, id) });
}

export const clearRecent = () => useFlow.setState({ recentViews: [] });

export const setForYouHidden = (forYouHidden: boolean) =>
  useFlow.setState({ forYouHidden });

/** Opens a ward's Combined ranking (Home's ward chips and ward pins). */
export function openWardRankings(ward: number) {
  useFlow.getState().set({
    ward,
    rankFocus: { id: "", ward, kind: "combined", key: Date.now() },
  });
  router.navigate("/ranks");
}
