// Buttons to app pages under a chatbot answer ("Open Data layers", "take me
// to the Excel tool"). Pure TypeScript: the chat screen turns each into a
// button in the same style as "View in Rankings" / "View on map".
import { appGuide, guideMatches } from "../config/appGuide";
import { answerLinks, type DeepLink } from "./chatDeepLinks";

export type PageLink = DeepLink;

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
 * Buttons for a question and its answer (the same for AI and built-in
 * answers), at most 3, most useful first: deep links set up for the question
 * (a ward's list, the hotspot map, the Watch list, a Glossary term, a Data
 * page), then the app guide's page buttons for "how do I" questions.
 */
/** Pages only City admins can open: never offered to anyone else. */
const adminPaths =
  /^\/(?:import|diagnostics|section\/update|about\/(?:excel|colab|downloads|timeline))(?:[?/]|$)/;

export function pageLinks(
  question: string,
  answer = "",
  admin = false,
): PageLink[] {
  const links = answerLinks(question, answer, guidePageLinks(question, answer, admin));
  return admin ? links : links.filter((l) => !adminPaths.test(l.path));
}

/** The app guide's page buttons: places the question asks about, else the places the answer names. */
function guidePageLinks(
  question: string,
  answer = "",
  admin = false,
): PageLink[] {
  const links: PageLink[] = [];
  const add = (link: PageLink | undefined) => {
    if (link && !links.some((l) => l.path === link.path)) links.push(link);
  };
  if (excelTool.test(question))
    add({ label: "Open the Excel tool", path: "/about/excel" });
  for (const g of guideMatches(question, admin)) add(g.link);
  if (!links.length)
    for (const p of placeNames)
      if (p.name.test(answer)) add(appGuide.find((g) => g.id === p.id)?.link);
  return links.slice(0, 3);
}
