// Buttons to app pages under a chatbot answer ("take me to the Excel tool").
// Pure TypeScript: the chat screen turns each into a button.
export type PageLink = { label: string; path: string };

const excelTool =
  /\b(?:excel tool|xlsm|macro(?:-enabled)? workbook|excel workbook)\b|\b(?:take me|go|open|show me)\b[^?]*\bexcel\b/i;

/** Page buttons for a question (the same for AI and built-in answers). */
export function pageLinks(question: string): PageLink[] {
  const links: PageLink[] = [];
  if (excelTool.test(question))
    links.push({ label: "Open the Excel tool", path: "/about/excel" });
  return links;
}
