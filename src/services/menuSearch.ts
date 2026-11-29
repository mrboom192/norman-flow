/**
 * Menu search: an item matches when every word typed appears somewhere in
 * its title, subtitle, section or extra keywords. Case and accents are
 * ignored, so "colour" style typos aside, "cafe" finds "Café". Pure.
 */
export type Searchable = {
  title: string;
  subtitle?: string;
  section: string;
  keywords?: string;
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9/]+/g, " ")
    .trim();

export function matchesQuery(item: Searchable, query: string) {
  const words = fold(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const haystack = fold(
    [item.title, item.subtitle, item.section, item.keywords].join(" "),
  );
  return words.every((word) => haystack.includes(word));
}
