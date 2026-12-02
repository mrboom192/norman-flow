import { useLocalSearchParams } from "expo-router";
import { AdminOnly } from "../../components/AdminOnly";
import { MenuScreen } from "../../components/MenuScreen";
import { menuGroup } from "../../config/menuGroups";

/** One Menu group's page (Findings, Crashes, Update data, Settings…). */
export default function MenuGroupPage() {
  const { group } = useLocalSearchParams<{ group: string }>();
  const g = menuGroup(group);
  const page = <MenuScreen group={g?.id ?? "findings"} />;
  // Update data is for City admins only.
  return g?.adminOnly ? <AdminOnly title={g.title}>{page}</AdminOnly> : page;
}
