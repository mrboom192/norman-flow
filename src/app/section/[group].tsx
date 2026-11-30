import { useLocalSearchParams } from "expo-router";
import { MenuScreen } from "../../components/MenuScreen";
import { menuGroup } from "../../config/menuGroups";

/** One Menu group's page (Findings, Crashes, Update data, Settings…). */
export default function MenuGroupPage() {
  const { group } = useLocalSearchParams<{ group: string }>();
  return <MenuScreen group={menuGroup(group)?.id ?? "findings"} />;
}
