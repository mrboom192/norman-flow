// "Compare with Lindsey St · Berry Rd → Jenkins Ave": compares the road
// segment shown with the last other road the person opened (road page, map
// card or an expanded ranking card). With no other road yet it reads
// "Compare…" and opens the search picker. Hidden in presenting mode.
import { router } from "expo-router";
import { GitCompare } from "lucide-react-native";
import { useEffect } from "react";
import type { ViewStyle } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import { useFlow } from "../store/useFlow";
import { Button } from "./ui";

/** Notes that a road was opened (most recent first, the last two kept). */
export function noteRoadOpened(id: string) {
  const recent = useFlow.getState().recentRoads;
  if (recent[0] === id) return;
  useFlow.setState({
    recentRoads: [id, ...recent.filter((r) => r !== id)].slice(0, 2),
  });
}

/** Records the road as opened while it's on screen. */
export function useNoteRoadOpened(id: string | undefined) {
  useEffect(() => {
    if (id) noteRoadOpened(id);
  }, [id]);
}

/** The last opened road other than `id`, for "Compare with …". */
export function useCompareTarget(id: string) {
  const recent = useFlow((s) => s.recentRoads);
  const results = useFlow((s) => s.results);
  const otherId = recent.find((r) => r !== id);
  return otherId
    ? results?.segments.find((s) => s.id === otherId)
    : undefined;
}

export function CompareWithButton({
  id,
  style,
  outline = true,
}: {
  id: string;
  style?: ViewStyle;
  outline?: boolean;
}) {
  const presenting = useFlow((s) => s.presenting);
  const other = useCompareTarget(id);
  if (presenting) return null;
  return (
    <Button
      outline={outline}
      icon={GitCompare}
      label={other ? `Compare with ${roadLabel(other)}` : "Compare…"}
      style={style}
      onPress={() =>
        router.push({
          pathname: "/compare",
          params: other ? { a: other.id, b: id } : { a: id },
        })
      }
    />
  );
}
