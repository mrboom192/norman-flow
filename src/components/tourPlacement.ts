// Where a tour step's highlighted item goes on screen: in the free space
// between the top obstruction (the status bar / notch safe area, plus any
// fixed bar along the top) and the top of the tour card. Centered when it
// fits, otherwise its top sits 16px below the obstruction so its title shows.
// The web helpers scroll the item's own scroll container there, adding a
// temporary spacer at the bottom of the page when it can't scroll far enough
// (removed when the tour ends or pauses).

/** Space kept between the free space's edges and the item. */
export const edgePad = 16;

export type FreeSpace = { top: number; bottom: number };

/** The free space, from the top obstruction to the card's top edge. */
export function freeSpace(obstructionTop: number, cardTop: number): FreeSpace {
  const top = obstructionTop + edgePad;
  return { top, bottom: Math.max(top, cardTop - edgePad) };
}

/** Where the item's top edge should be (window y). */
export function targetTop(itemHeight: number, space: FreeSpace) {
  const free = space.bottom - space.top;
  return itemHeight <= free ? space.top + (free - itemHeight) / 2 : space.top;
}

/**
 * How far to scroll: the new scroll offset (clamped at 0), and how much
 * extra room the page needs at its bottom to get there.
 */
export function scrollPlan(
  itemTop: number,
  itemHeight: number,
  space: FreeSpace,
  scrollTop: number,
  maxScroll: number,
) {
  const next = Math.max(0, scrollTop + itemTop - targetTop(itemHeight, space));
  return { scrollTop: next, extra: Math.max(0, Math.ceil(next - maxScroll)) };
}

/**
 * Which side the card goes on: the bottom, unless the item can't sit above
 * it (a fixed item low on the screen, like the tab bar) and fits below a
 * card at the top.
 */
export function cardSide(
  item: { top: number; bottom: number },
  cardHeight: number,
  limits: { top: number; bottom: number },
): "top" | "bottom" {
  const bottomCardTop = limits.bottom;
  if (item.bottom <= bottomCardTop - 8) return "bottom";
  if (item.top >= limits.top + cardHeight + 8) return "top";
  return "bottom";
}

// ---- Web --------------------------------------------------------------------

const isWeb = () => typeof document !== "undefined" && typeof window !== "undefined";

/** A CSS length in px, read through a hidden probe (env() and var() included). */
function cssPx(value: string) {
  if (!isWeb()) return 0;
  const probe = document.createElement("div");
  probe.style.cssText = `position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:${value}`;
  document.body.appendChild(probe);
  const px = probe.getBoundingClientRect().height;
  probe.remove();
  return Number.isFinite(px) ? px : 0;
}

/** The status bar / notch area at the top (the app's strip height on iPhones). */
export const safeTopPx = () => cssPx("var(--nf-safe-top, env(safe-area-inset-top, 0px))");
export const safeBottomPx = () => cssPx("env(safe-area-inset-bottom, 0px)");

/**
 * The lowest edge of anything fixed or sticky along the top of the screen
 * (the status bar strip, a sticky header), not counting full-screen layers
 * like the tour itself.
 */
export function topObstruction(skip?: Element | null) {
  let bottom = safeTopPx();
  if (!isWeb()) return bottom;
  const tall = window.innerHeight * 0.5;
  for (const el of document.querySelectorAll<HTMLElement>("body *")) {
    if (skip && skip.contains(el)) continue;
    const pos = getComputedStyle(el).position;
    if (pos !== "fixed" && pos !== "sticky") continue;
    const r = el.getBoundingClientRect();
    if (!r.height || r.height > tall || r.width < window.innerWidth * 0.5) continue;
    if (r.top > bottom + 2) continue;
    if (getComputedStyle(el).visibility === "hidden" || getComputedStyle(el).display === "none") continue;
    bottom = Math.max(bottom, r.bottom);
  }
  return bottom;
}

/** The nearest ancestor that scrolls vertically (or the page itself). */
export function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if (oy === "auto" || oy === "scroll") return p;
  }
  const page = document.scrollingElement as HTMLElement | null;
  return page && page.scrollHeight > page.clientHeight ? page : null;
}

const spacers = new Map<HTMLElement, HTMLElement>();

/** Removes every spacer the tour added (tour ended or paused). */
export function clearTourSpacers() {
  for (const spacer of spacers.values()) spacer.remove();
  spacers.clear();
}

/**
 * Scrolls `el` into the free space (web). Adds or grows a spacer at the end
 * of its scroll container when the page is too short to scroll that far.
 * Returns false when nothing scrolls it (a fixed item).
 */
export function scrollIntoSpace(el: HTMLElement, space: FreeSpace) {
  const scroller = scrollParent(el);
  if (!scroller) return false;
  const page = scroller === document.scrollingElement;
  const box = el.getBoundingClientRect();
  const max = scroller.scrollHeight - scroller.clientHeight;
  const plan = scrollPlan(box.top, box.height, space, scroller.scrollTop, max);
  if (plan.extra > 0) {
    const holder = (page ? document.body : (scroller.firstElementChild as HTMLElement | null)) ?? scroller;
    let spacer = spacers.get(scroller);
    if (!spacer || !spacer.isConnected) {
      spacer = document.createElement("div");
      spacer.dataset.tourSpacer = "1";
      spacer.setAttribute("aria-hidden", "true");
      spacer.style.cssText = "flex-shrink:0;width:1px;pointer-events:none";
      holder.appendChild(spacer);
      spacers.set(scroller, spacer);
    }
    spacer.style.height = `${(parseFloat(spacer.style.height) || 0) + plan.extra}px`;
  }
  scroller.scrollTop = plan.scrollTop;
  return true;
}

/** Calls `fn` when fonts finish loading or an image loads in the next few seconds. */
export function onLateLayout(fn: () => void) {
  if (!isWeb()) return () => {};
  let live = true;
  void document.fonts?.ready.then(() => live && fn());
  const onLoad = (e: Event) => {
    if (live && (e.target as HTMLElement | null)?.tagName === "IMG") fn();
  };
  document.addEventListener("load", onLoad, true);
  const stop = setTimeout(() => document.removeEventListener("load", onLoad, true), 4000);
  return () => {
    live = false;
    clearTimeout(stop);
    document.removeEventListener("load", onLoad, true);
  };
}
