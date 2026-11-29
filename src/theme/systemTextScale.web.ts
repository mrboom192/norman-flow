// Browsers don't report the phone's text size directly. iOS Safari sizes the
// `-apple-system-body` font from the Dynamic Type setting (17px at the
// standard size); other browsers report their default font size setting on
// the root element (16px standard). Read once per visit.
let cached: number | null | undefined;
export function webSystemTextScale(): number | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (typeof document === "undefined" || !document.body) return cached;
  try {
    const probe = document.createElement("span");
    probe.style.cssText =
      "position:absolute;visibility:hidden;pointer-events:none;font:-apple-system-body";
    document.body.appendChild(probe);
    const apple = probe.style.font ? getComputedStyle(probe).fontSize : "";
    probe.remove();
    const applePx = parseFloat(apple);
    if (CSS.supports?.("font", "-apple-system-body") && applePx > 0)
      return (cached = applePx / 17);
    const rootPx = parseFloat(
      getComputedStyle(document.documentElement).fontSize,
    );
    if (rootPx > 0) cached = rootPx / 16;
  } catch {
    cached = null;
  }
  return cached;
}
