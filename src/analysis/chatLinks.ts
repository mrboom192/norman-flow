// Buttons to app pages under a chatbot answer ("Open Data layers", "take me
// to the Excel tool"). Pure TypeScript: the chat screen turns each into a
// button in the same style as "View in Rankings" / "View on map".
import { appGuide, guideMatches } from "../config/appGuide";

export type PageLink = { label: string; path: string };

const excelTool =
  /\b(?:excel tool|xlsm|macro(?:-enabled)? workbook|excel workbook)\b|\b(?:take me|go|open|show me)\b[^?]*\bexcel\b/i;

// Places an answer can name ("…open Data layers…" → the Data layers button).
const placeNames: { name: RegExp; id: string }[] = [
  { name: /\bWard (?:names|colors)\b|\bWard boundaries\b/, id: "ward-display" },
  { name: /\bData layers\b/, id: "layers" },
  { name: /\bAt a glance\b/, id: "glance" },
  { name: /\bMenu → Settings\b/, id: "settings" },
  { name: /\bMenu → Update data\b|\bAdd new data & re-rank\b/, id: "update" },
  { name: /\bAccount page\b/, id: "account" },
];

/**
 * Page buttons for a question and its answer (the same for AI and built-in
 * answers): the places the question asks about, else the places the answer
 * names. At most two.
 */
export function pageLinks(question: string, answer = ""): PageLink[] {
  const links: PageLink[] = [];
  const add = (link: PageLink | undefined) => {
    if (link && !links.some((l) => l.path === link.path)) links.push(link);
  };
  if (excelTool.test(question))
    add({ label: "Open the Excel tool", path: "/about/excel" });
  for (const g of guideMatches(question)) add(g.link);
  if (!links.length)
    for (const p of placeNames)
      if (p.name.test(answer)) add(appGuide.find((g) => g.id === p.id)?.link);
  return links.slice(0, 2);
}
