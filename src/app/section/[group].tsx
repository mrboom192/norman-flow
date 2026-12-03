import { useLocalSearchParams } from "expo-router";
import { AdminOnly } from "../../components/AdminOnly";
import { MenuScreen } from "../../components/MenuScreen";
import { menuGroup, menuGroups } from "../../config/menuGroups";

/** One HTML file per group page, so a refresh or a shared link works. */
export function generateStaticParams() {
  return menuGroups.filter((g) => !g.href).map(({ id }) => ({ group: id }));
}

/** One Menu group's page (Findings, Crashes, Update data, Settings…). */
export default function MenuGroupPage() {
  const { group } = useLocalSearchParams<{ group: string }>();
  const g = menuGroup(group);
  const page = <MenuScreen group={g?.id ?? "findings"} />;
  // Update data is for City admins only.
  return g?.adminOnly ? <AdminOnly title={g.title}>{page}</AdminOnly> : page;
}
