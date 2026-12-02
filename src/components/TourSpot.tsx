// A view the guided tours can highlight, on pages that provide
// TourScrollContext (InfoPage does). Renders a plain View otherwise.
import { type ReactNode, useContext } from "react";
import { View, type ViewStyle } from "react-native";
import {
  TourScrollContext,
  type TourTargetId,
  useTourTarget,
} from "./tourTargets";

export function TourSpot({
  id,
  children,
  style,
}: {
  id: TourTargetId;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const scroll = useContext(TourScrollContext);
  const target = useTourTarget(id, scroll);
  return (
    // Never wider than its row, so a long button label inside it wraps.
    <View {...target} style={[{ maxWidth: "100%" }, style]}>
      {children}
    </View>
  );
}
