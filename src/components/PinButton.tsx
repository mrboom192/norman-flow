// "Pin to Home" on road pages and each ward's Rankings view. Pinned items
// show in Home's "For you" section (six at most).
import { Pin, PinOff } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { type HomePin, isPinned } from "../analysis/homePrefs";
import { pinsFullMessage, togglePin } from "../services/homePins";
import { useFlow } from "../store/useFlow";
import { Button, T } from "./ui";

export function PinButton({
  pin,
  compact,
}: {
  pin: HomePin;
  /** A smaller outlined chip (the Rankings toolbar). */
  compact?: React.ComponentType<{
    pinned: boolean;
    onPress: () => void;
  }>;
}) {
  const pinned = useFlow((s) => isPinned(s.homePins, pin));
  const [full, setFull] = useState(false);
  const press = () => setFull(!togglePin(pin));
  const Compact = compact;
  return (
    <View style={{ gap: 6 }}>
      {Compact ? (
        <Compact pinned={pinned} onPress={press} />
      ) : (
        <Button
          outline
          icon={pinned ? PinOff : Pin}
          label={pinned ? "Unpin from Home" : "Pin to Home"}
          onPress={press}
        />
      )}
      {full && (
        <T muted size={12} accessibilityLiveRegion="polite">
          {pinsFullMessage}
        </T>
      )}
    </View>
  );
}
