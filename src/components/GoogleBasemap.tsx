import { useEffect, useRef, useState } from "react";

type Camera = { center: { lat: number; lng: number }; zoom: number };
export type BasemapStatus = "loading" | "ready" | "unavailable";
type MapInstance = {
  moveCamera: (camera: Camera) => void;
  setMapTypeId: (type: string) => void;
  addListener: (
    event: "tilesloaded" | "idle",
    callback: () => void,
  ) => { remove: () => void };
};
type Maps = {
  Map: new (
    host: HTMLDivElement,
    options: Camera & {
      mapTypeId: string;
      disableDefaultUI: boolean;
      gestureHandling: string;
      keyboardShortcuts: boolean;
      isFractionalZoomEnabled: boolean;
      clickableIcons: boolean;
    },
  ) => MapInstance;
  event?: { trigger: (instance: MapInstance, name: string) => void };
};
type MapsWindow = Window & {
  google?: { maps: Maps };
  gm_authFailure?: () => void;
  normanFlowMapsReady?: () => void;
};

let api: Promise<Maps> | undefined;
let authorizationFailed = false;
const authListeners = new Set<() => void>();

function loadMaps(key: string) {
  const browser = window as MapsWindow;
  api ??= new Promise<Maps>((resolve, reject) => {
    const previousAuthFailure = browser.gm_authFailure;
    browser.gm_authFailure = () => {
      authorizationFailed = true;
      reject(new Error("Google Maps authorization failed."));
      authListeners.forEach((listener) => listener());
      previousAuthFailure?.();
    };
    if (browser.google?.maps?.Map) {
      resolve(browser.google.maps);
      return;
    }
    const script = document.createElement("script");
    const url = new URL("https://maps.googleapis.com/maps/api/js");
    url.search = new URLSearchParams({
      key,
      loading: "async",
      callback: "normanFlowMapsReady",
      v: "quarterly",
      auth_referrer_policy: "origin",
    }).toString();
    browser.normanFlowMapsReady = () => {
      delete browser.normanFlowMapsReady;
      if (browser.google?.maps?.Map) resolve(browser.google.maps);
      else reject(new Error("Google Maps did not initialize."));
    };
    script.async = true;
    script.src = url.href;
    script.onerror = () => {
      delete browser.normanFlowMapsReady;
      script.remove();
      reject(new Error("Google Maps could not be loaded."));
    };
    document.head.append(script);
  });
  // A failed load (offline, blocked script) can be tried again: forget it so
  // Retry loads the script afresh. A refused key stays refused.
  api.catch(() => {
    if (!authorizationFailed) api = undefined;
  });
  return api;
}

/**
 * Starts loading Google's map script ahead of time (the tour does this a
 * step before the full map), so the street tiles arrive sooner. Does nothing
 * without a map key, offline, or off the web; a failure is tried again later.
 */
export function preloadBasemap() {
  if (typeof window === "undefined" || !googleMapsWebKey) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  loadMaps(googleMapsWebKey).catch(() => {});
}

/** How long the map may be on screen without loading before it says so. */
export const basemapTimeoutMs = 12_000;

export const googleMapsWebKey =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY?.trim();

export function GoogleBasemap({
  camera,
  type,
  onStatus,
  passive = false,
}: {
  camera: Camera;
  /**
   * The Home preview: the map ignores touches and clicks, so dragging a
   * finger over it scrolls the page (panning is in the full map).
   */
  passive?: boolean;
  /** Google map type id: roadmap, satellite or hybrid (imagery with labels). */
  type: string;
  onStatus: (status: BasemapStatus) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const latest = useRef({ camera, type });
  const [status, setStatus] = useState<BasemapStatus>("loading");

  useEffect(() => {
    latest.current = { camera, type };
    map.current?.moveCamera(camera);
    map.current?.setMapTypeId(type);
  }, [camera, type]);

  useEffect(() => {
    const element = host.current;
    if (!element || !googleMapsWebKey) return;
    let cancelled = false;
    const listeners: ReturnType<MapInstance["addListener"]>[] = [];
    const fail = () => {
      if (!cancelled) setStatus("unavailable");
    };
    // Gives up after 12 seconds of the map being on screen without tiles (or
    // without the script). While it's hidden (under Welcome on a first
    // visit, in a background tab, on another tab of the app) the clock waits,
    // so a slow first visit doesn't end in "Map couldn't load".
    let timeout = 0;
    const onScreen = () => {
      if (document.visibilityState !== "visible") return false;
      const box = element.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return false;
      // Showing means the map is what's on top at its center: not covered
      // by Welcome or another screen, and not scrolled out of view.
      const hit = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      // (The Home preview ignores taps, so the hit is the card around it.)
      return Boolean(
        hit && (hit.contains(element) || element.parentElement?.contains(hit)),
      );
    };
    // A street tile has arrived and drawn. Google's "tilesloaded" event
    // doesn't always fire (seen in Safari), so the tiles themselves count.
    const tilesShown = () =>
      Array.from(element.querySelectorAll("img")).some(
        (img) =>
          img.complete &&
          img.naturalWidth > 0 &&
          /\/vt|kh\?|\/kh/.test(img.src),
      ) || element.querySelector("canvas") !== null;
    const ready = () => {
      if (cancelled || authorizationFailed) return;
      window.clearTimeout(timeout);
      setStatus("ready");
    };
    let waited = 0;
    const tick = () => {
      if (map.current && tilesShown()) {
        ready();
        return;
      }
      if (onScreen()) waited += 1000;
      if (waited >= basemapTimeoutMs) fail();
      else timeout = window.setTimeout(tick, 1000);
    };
    timeout = window.setTimeout(tick, 1000);
    authListeners.add(fail);
    let maps: Maps | undefined;
    // Creates the map once its box has a size: a map made in a 0 × 0 box
    // (a card still being laid out) can stay blank with no street tiles.
    const create = () => {
      if (cancelled || map.current || !maps) return;
      if (authorizationFailed) {
        fail();
        return;
      }
      const box = element.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      map.current = new maps.Map(element, {
        ...latest.current.camera,
        mapTypeId: latest.current.type,
        disableDefaultUI: true,
        gestureHandling: "none",
        keyboardShortcuts: false,
        isFractionalZoomEnabled: true,
        clickableIcons: false,
      });
      listeners.push(
        map.current.addListener("tilesloaded", ready),
        map.current.addListener("idle", () => {
          if (tilesShown()) ready();
        }),
      );
    };
    // When the box changes size, create the map if it's waiting, or tell
    // Google to redraw the tiles for the new size.
    const resize =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            // A hidden screen (display: none while Layers, a road page or
            // another screen is on top) measures 0 × 0. Telling Google to
            // resize to nothing can leave it blank or black when the screen
            // shows again, so wait for the real size.
            const box = element.getBoundingClientRect();
            if (box.width <= 0 || box.height <= 0) return;
            if (!map.current) create();
            else {
              maps?.event?.trigger(map.current, "resize");
              map.current.moveCamera(latest.current.camera);
            }
          })
        : null;
    resize?.observe(element);
    loadMaps(googleMapsWebKey)
      .then((loaded) => {
        maps = loaded;
        create();
      })
      .catch(fail);
    return () => {
      cancelled = true;
      authListeners.delete(fail);
      window.clearTimeout(timeout);
      resize?.disconnect();
      listeners.forEach((l) => l.remove());
      map.current = null;
      element.replaceChildren();
    };
  }, []);

  useEffect(() => onStatus(status), [onStatus, status]);

  return (
    <div
      ref={host}
      style={{
        position: "absolute",
        inset: 0,
        // Visible as soon as Google draws: hiding it until "ready" left
        // the streets hidden whenever that signal didn't come.
        visibility: status === "unavailable" ? "hidden" : "visible",
        pointerEvents: passive ? "none" : undefined,
        touchAction: passive ? "auto" : undefined,
      }}
    />
  );
}
