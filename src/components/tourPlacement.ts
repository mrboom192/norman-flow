// Where a tour step's highlighted item and its card go. The free space runs
// from below the status bar / notch (and the status strip) to above the tab
// bar and the home indicator, with 16px at each end. The item is scrolled to
// the middle of it, and the card sits right next to the item (above when
// there's room, otherwise below) with a 12px gap and an arrow pointing at it.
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
export const fitsWithCard = (itemHeight: number, cardHeight: number, space: FreeSpace) =>
  itemHeight + 2 * ring + cardGap + cardHeight <= space.bottom - space.top;

/**
 * Where the item's top edge should go: the middle of the free space, moved
 * just enough that the card fits above it; a tall item's top goes just below
 * the top edge (its title shows, the card goes below).
 */
export function targetTop(itemHeight: number, cardHeight: number, space: FreeSpace) {
  if (!fitsWithCard(itemHeight, cardHeight, space)) return space.top + ring;
  const centered = space.top + (space.bottom - space.top - itemHeight) / 2;
  const above = centered - ring - cardGap - cardHeight >= space.top;
  return above ? centered : space.top + cardHeight + cardGap + ring;
}

/**
 * Where the card goes for an item at this position (after scrolling, or a
 * fixed item like the tab bar): above when there's room, else below, else
 * (a tall item) at the bottom of the free space under its visible top part.
 */
export function cardPlacement(
  item: { top: number; bottom: number },
  cardHeight: number,
  space: FreeSpace,
): { side: "above" | "below"; top: number } {
  const aboveTop = item.top - ring - cardGap - cardHeight;
  // 1px of slack for rounding (the item is placed for exactly this fit).
  if (aboveTop >= space.top - 1) return { side: "above", top: Math.max(aboveTop, space.top - 1) };
  const belowTop = item.bottom + ring + cardGap;
  if (belowTop + cardHeight <= space.bottom + 1) return { side: "below", top: belowTop };
  // Low on the screen with no room under it (the tab bar): above, as high as needed.
  if (item.top > space.bottom) return { side: "above", top: Math.max(space.top - edgePad, aboveTop) };
  return { side: "below", top: Math.max(space.top, space.bottom - cardHeight) };
}

/** Where the card's arrow sits along its edge (px from the card's left). */
export const arrowLeft = (itemLeft: number, itemRight: number, cardLeft: number, cardWidth: number) =>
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

/**
 * The edges the tour keeps clear (web): below the status bar / notch and the
 * status strip; above the phone tab bar and the home indicator. Cheap: a
 * probe for the safe areas and two known elements, no page-wide scan.
 */
export function screenEdges(height: number) {
  const top = Math.max(
    cssPx("var(--nf-safe-top, env(safe-area-inset-top, 0px))"),
    visibleBottom(document.getElementById("nf-status")),
  );
  let bottom = height - cssPx("env(safe-area-inset-bottom, 0px)");
  const bar = document.querySelector<HTMLElement>('[aria-label="Main sections"]');
  const r = bar?.getBoundingClientRect();
  // The phone tab bar (a bottom bar across the screen, not the desktop sidebar).
  if (r && r.height && r.width > window.innerWidth * 0.5 && r.top > height * 0.5)
    bottom = Math.min(bottom, r.top);
  return { top, bottom };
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
export function scrollIntoSpace(el: HTMLElement, cardHeight: number, space: FreeSpace) {
  const scroller = scrollParent(el);
  if (!scroller) return false;
  const page = scroller === document.scrollingElement;
  const box = el.getBoundingClientRect();
  const max = scroller.scrollHeight - scroller.clientHeight;
  const plan = scrollPlan(box.top, box.height, cardHeight, space, scroller.scrollTop, max);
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
    // Content stretched to fill the screen takes up part of the spacer:
    // grow it until the page really scrolls that far.
    for (let i = 0; i < 3; i++) {
      const short = plan.scrollTop - (scroller.scrollHeight - scroller.clientHeight);
      if (short <= 0.5) break;
      spacer.style.height = `${parseFloat(spacer.style.height) + Math.ceil(short)}px`;
    }
  }
  if (Math.abs(scroller.scrollTop - plan.scrollTop) > 0.5) scroller.scrollTop = plan.scrollTop;
  return true;
}

/**
 * Calls `onStable(rect)` once `el` has stopped moving (the same box on two
 * checks in a row, after at least four): after a page's slide-in, a map's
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
    if ((checks >= 4 && same >= 2) || Date.now() - started > 1200) return finish();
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
  const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(soon) : null;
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
