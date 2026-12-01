import { formatTimeLeft } from "../services/feedback";
import { fonts, useTheme } from "../theme";
import { T } from "./ui";

/**
 * "You can edit this for 20 minutes" with the time left, or, once it's over,
 * "Sent · can't be edited."
 */
export function EditCountdown({ timeLeft }: { timeLeft: number }) {
  const c = useTheme();
  return timeLeft > 0 ? (
    <T size={14} accessibilityLiveRegion="polite" style={{ color: c.ink }}>
      You can edit this for 20 minutes ·{" "}
      <T size={14} style={{ fontFamily: fonts.bold }}>
        {formatTimeLeft(timeLeft)} left
      </T>
    </T>
  ) : (
    <T muted size={14}>
      Sent · can’t be edited.
    </T>
  );
}

