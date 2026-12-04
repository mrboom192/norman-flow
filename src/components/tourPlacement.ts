// Where a tour step's highlighted item and its card go. The free space runs
// from below the status bar / notch (and the status strip) to above the tab
// bar and the home indicator, with 16px at each end. The item is scrolled to
// the middle of it, and the card sits right next to the item (below an item
// in the upper half, above one in the lower half, else wherever it fits) with
// a 12px gap and an arrow pointing at it. The card never goes above the top
// edge + 8px and never covers its item (checked after every placement).
// An item too tall to fit with the card shows its top part, card below.
// When a page can't scroll far enough, a temporary spacer is added at its
// bottom, removed when the tour ends or pauses.

/** Space kept between the free space's edges and the highlight. */
export const edgePad = 16;
/** Gap between the highlight's outline and the card. */
export const cardGap = 12;
/** The highlight ring around the item: 6px padding plus a 3px outline. */
export const ring = 9;

export type FreeSpace = { top: number; bottom: number };

/** The free space between the top and bottom edges. */
export function freeSpace(topEdge: number, bottomEdge: number): FreeSpace {
  const top = topEdge + edgePad;
  return { top, bottom: Math.max(top, bottomEdge - edgePad) };
}

/** The item and its card fit together in the space. */
export const fitsWithCard = (
  itemHeight: number,
  cardHeight: number,
  space: FreeSpace,
) => itemHeight + 2 * ring + cardGap + cardHeight <= space.bottom - space.top;

/**
 * Where the item's top edge should go: the middle of the free space, moved
 * up just enough that the card fits below it (the card goes under an item in
 * the upper half, with its arrow pointing up); a tall item's top goes just
 * below the top edge (its title shows, the card goes below).
 */
export function targetTop(
  itemHeight: number,
  cardHeight: number,
  space: FreeSpace,
) {
  if (!fitsWithCard(itemHeight, cardHeight, space)) return space.top + ring;
  const centered = space.top + (space.bottom - space.top - itemHeight) / 2;
  const highest = space.bottom - cardHeight - cardGap - ring - itemHeight;
  return Math.min(centered, highest);
}

/** The card's top is never closer than this to the status bar / notch. */
export const safeGap = 8;

/**
 * Where the card goes for an item at this position (after scrolling, or a
 * fixed item like the tab bar): above when there's room, else below, else
 * (a tall item) at the bottom of the free space under its visible top part.
 * The card's top is never above the top edge + 8px (`safeGap`).
 */
export function cardPlacement(
  item: { top: number; bottom: number },
  cardHeight: number,
  space: FreeSpace,
): { side: "above" | "below"; top: number } {
  const minTop = space.top - edgePad + safeGap;
  const aboveTop = item.top - ring - cardGap - cardHeight;
  const belowTop = item.bottom + ring + cardGap;
  // 1px of slack for rounding (the item is placed for exactly this fit).
  const fitsAbove = aboveTop >= space.top - 1;
  const fitsBelow = belowTop + cardHeight <= space.bottom + 1;
  const above = { side: "above" as const, top: Math.max(aboveTop, minTop) };
  const below = { side: "below" as const, top: Math.max(belowTop, minTop) };
  // An item in the upper half gets the card below it; in the lower half, above.
  const upper = (item.top + item.bottom) / 2 <= (space.top + space.bottom) / 2;
  if (upper ? fitsBelow : fitsAbove) return upper ? below : above;
  if (upper ? fitsAbove : fitsBelow) return upper ? above : below;
  // Low on the screen with no room under it (the tab bar): above, as high as needed.
  if (item.top > space.bottom)
    return { side: "above", top: Math.max(minTop, aboveTop) };
  // Tight fits, using the 16px margins (an item that can't scroll, large text).
  if (aboveTop >= minTop) return { side: "above", top: aboveTop };
  if (belowTop >= minTop && belowTop + cardHeight <= space.bottom + edgePad)
    return { side: "below", top: belowTop };
  return { side: "below", top: Math.max(space.top, space.bottom - cardHeight) };
}

export type Box = { top: number; bottom: number; left: number; right: number };

/** The card and the highlight overlap (1px of slack). */
export const overlaps = (a: Box, b: Box) =>
  a.top < b.bottom - 1 &&
  b.top < a.bottom - 1 &&
  a.left < b.right - 1 &&
  b.left < a.right - 1;

/**
 * The check run after every placement: the card must sit fully below the
 * status bar (top edge + 8px) and must not cover the highlighted item.
 * Returns the problems found (empty when the placement is good).
 */
export function placementProblems(
  card: Box,
  highlight: Box | null,
  topEdge: number,
) {
  const problems: string[] = [];
  if (card.top < topEdge + safeGap - 0.5)
    problems.push("card under the status bar");
  if (highlight && overlaps(card, highlight))
    problems.push("card covers its target");
  return problems;
}

/**
 * Re-places a card that failed the check: the other side of the item, then
 * pushed below the status bar. Returns the new top and side, or null when
 * nothing works (the caller logs a warning in development builds).
 */
export function replaceCard(
  item: Box,
  cardHeight: number,
  space: FreeSpace,
  card: Box,
): { side: "above" | "below"; top: number } | null {
  const minTop = space.top - edgePad + safeGap;
  const options: { side: "above" | "below"; top: number }[] = [
    { side: "below", top: Math.max(minTop, item.bottom + ring + cardGap) },
    { side: "above", top: item.top - ring - cardGap - cardHeight },
  ];
  for (const o of options) {
    const box = { ...card, top: o.top, bottom: o.top + cardHeight };
    if (box.bottom > space.bottom + edgePad) continue;
    const hl = { ...item, top: item.top - ring, bottom: item.bottom + ring };
    if (placementProblems(box, hl, minTop - safeGap).length === 0) return o;
  }
  return null;
}

/** Where the card's arrow sits along its edge (px from the card's left). */
export const arrowLeft = (
  itemLeft: number,
  itemRight: number,
  cardLeft: number,
  cardWidth: number,
) =>
  Math.min(Math.max((itemLeft + itemRight) / 2 - cardLeft, 24), cardWidth - 24);

/**
 * How far to scroll: the new scroll offset (clamped at 0), and how much
 * extra room the page needs at its bottom to get there.
 */
export function scrollPlan(
  itemTop: number,
  itemHeight: number,
  cardHeight: number,
  space: FreeSpace,
  scrollTop: number,
  maxScroll: number,
) {
  let next = scrollTop + itemTop - targetTop(itemHeight, cardHeight, space);
  // Near the top of a page the item can't move down far enough for the card
  // to go above it: move it up instead, with the card below.
  // (Only when the card wouldn't fit under it where it stands at the top.)
  const atTop = scrollTop + itemTop;
  if (
    next < 0 &&
    fitsWithCard(itemHeight, cardHeight, space) &&
    atTop + itemHeight + ring + cardGap + cardHeight > space.bottom
  )
    next = scrollTop + itemTop - (space.top + ring);
  next = Math.max(0, next);
  return { scrollTop: next, extra: Math.max(0, Math.ceil(next - maxScroll)) };
}

// ---- Web --------------------------------------------------------------------

const isWeb = () =>
  typeof document !== "undefined" && typeof window !== "undefined";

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

/**
 * The edges the tour keeps clear (web): below the status bar / notch and the
 * status strip; above the phone tab bar and the home indicator. Cheap: a
 * probe for the safe areas and two known elements, no page-wide scan.
 */
export function screenEdges(height: number) {
  const top = Math.max(
    cssPx("var(--nf-safe-top, env(safe-area-inset-top, 0px))"),
    visibleBottom(document.getElementById("nf-status")),
    iphoneSafariTop(),
  );
  let bottom = height - cssPx("env(safe-area-inset-bottom, 0px)");
  // The phone tab bar (a bottom bar across the screen, not the desktop
  // sidebar). Hidden copies (other tabs' layouts) measure 0 and are skipped.
  for (const bar of document.querySelectorAll<HTMLElement>(
    '[aria-label="Main sections"]',
  )) {
    const r = bar.getBoundingClientRect();
    if (r.height && r.width > window.innerWidth * 0.5 && r.top > height * 0.5)
      bottom = Math.min(bottom, r.top);
  }
  return { top, bottom };
}
/**
 * iPhone Safari in a tab (not the home-screen app) reports no top inset, yet
 * draws its status bar and its blur over the top of the page: keep the
 * tallest iPhone status bar (Dynamic Island) clear there.
 */
export const iphoneStatusBar = 62;
export function iphoneSafariTop() {
  if (!isWeb()) return 0;
  const ua = navigator.userAgent;
  // iPhones only: iPad Safari puts its toolbar above the page.
  if (!/iPhone|iPod/.test(ua)) return 0;
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches;
  if (standalone) return 0;
  // Landscape phones hide the status bar.
  return window.innerWidth > window.innerHeight && window.innerHeight < 500
    ? 0
    : iphoneStatusBar;
}

function visibleBottom(el: HTMLElement | null) {
  if (!el || getComputedStyle(el).display === "none") return 0;
  return el.getBoundingClientRect().bottom;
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
 * Scrolls `el` to its place in the free space (web). Adds or grows a spacer
 * at the end of its scroll container when the page is too short to scroll
 * that far. Returns false when nothing scrolls it (a fixed item).
 */
/**
 * How far a sheet that's still sliding in (its open animation moves it up
 * from below the screen) is from where it will rest. Scrolling plans use the
 * resting place, so an item in a sheet that just opened isn't scrolled past.
 */
export function slideOffset(el: HTMLElement) {
  const sheet = el.closest("dialog");
  if (!sheet) return 0;
  const t = getComputedStyle(sheet).transform;
  if (!t || t === "none" || typeof DOMMatrixReadOnly === "undefined") return 0;
  try {
    return new DOMMatrixReadOnly(t).m42;
  } catch {
    return 0;
  }
}

export function scrollIntoSpace(
  el: HTMLElement,
  cardHeight: number,
  space: FreeSpace,
) {
  const scroller = scrollParent(el);
  if (!scroller) return false;
  const page = scroller === document.scrollingElement;
  const box = el.getBoundingClientRect();
  const max = scroller.scrollHeight - scroller.clientHeight;
  const plan = scrollPlan(
    box.top - slideOffset(el),
    box.height,
    cardHeight,
    space,
    scroller.scrollTop,
    max,
  );
  if (plan.extra > 0) {
    const holder =
      (page
        ? document.body
        : (scroller.firstElementChild as HTMLElement | null)) ?? scroller;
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
    // Content stretched to fill the screen takes up part of the spacer:
    // grow it until the page really scrolls that far.
    for (let i = 0; i < 3; i++) {
      const short =
        plan.scrollTop - (scroller.scrollHeight - scroller.clientHeight);
      if (short <= 0.5) break;
      spacer.style.height = `${parseFloat(spacer.style.height) + Math.ceil(short)}px`;
    }
  }
  // True only when the page really moved (a fixed bar near the top, or a
  // page already as far as it goes, can't be scrolled: show it as it is).
  const before = scroller.scrollTop;
  if (Math.abs(before - plan.scrollTop) > 0.5)
    scroller.scrollTop = plan.scrollTop;
  return Math.abs(scroller.scrollTop - before) > 0.5;
}

/**
 * Calls `onStable(rect)` once `el` has stopped moving (the same box on two
 * checks in a row, after at least three): after a page's slide-in, a map's
 * first layout or a scroll. Checks run on animation frames, with a timer as
 * well (frames pause in background tabs), and it gives up waiting after
 * 1.2s. Returns a cancel.
 */
export function whenSettled(el: HTMLElement, onStable: (r: DOMRect) => void) {
  let last = "";
  let same = 0;
  let checks = 0;
  let done = false;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const started = Date.now();
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    onStable(el.getBoundingClientRect());
  };
  const tick = () => {
    if (done) return;
    const r = el.getBoundingClientRect();
    const key = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
    same = key === last ? same + 1 : 0;
    last = key;
    checks++;
    if ((checks >= 3 && same >= 2) || Date.now() - started > 1200)
      return finish();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = requestAnimationFrame(tick);
    timer = setTimeout(tick, 34);
  };
  frame = requestAnimationFrame(tick);
  timer = setTimeout(tick, 34);
  return () => {
    done = true;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

/**
 * Re-measures (once per frame at most) when anything scrolls, the item
 * changes size, fonts finish loading, and every 250ms while the step shows.
 * Returns the cleanup.
 */
export function watchTarget(el: HTMLElement, measure: () => void) {
  let queued = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    cancelAnimationFrame(queued);
    clearTimeout(timer);
    queued = 0;
    timer = undefined;
    measure();
  };
  // Once per frame at most (a timer too, as frames pause in background tabs).
  const soon = () => {
    if (queued || timer) return;
    queued = requestAnimationFrame(run);
    timer = setTimeout(run, 50);
  };
  document.addEventListener("scroll", soon, true);
  const resize =
    typeof ResizeObserver !== "undefined" ? new ResizeObserver(soon) : null;
  resize?.observe(el);
  let live = true;
  void document.fonts?.ready.then(() => live && soon());
  // Things above the item can move it without a scroll or resize (a card
  // opening, an image arriving): a light check a few times a second.
  const poll = setInterval(soon, 250);
  return () => {
    live = false;
    clearInterval(poll);
    cancelAnimationFrame(queued);
    clearTimeout(timer);
    document.removeEventListener("scroll", soon, true);
    resize?.disconnect();
  };
}
