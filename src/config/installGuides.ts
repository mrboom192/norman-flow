import type {
  InstallGuideId,
  InstallPlatform,
} from "../services/installPlatform";

/** Icons drawn in each step; they mirror the browser's own buttons. */
export type GuideIcon =
  | "share"
  | "addSquare"
  | "more"
  | "moreVertical"
  | "menu"
  | "installMonitor"
  | "appWindow"
  | "check"
  | "download"
  | "compass"
  | "phone"
  | "copy"
  | "external"
  | "plus"
  | "home"
  | "globe";

/** Screenshots shown in a step (assets/images/install-*.png). */
export type GuideImageId = "more-button" | "add-sheet";

export type GuideStep = {
  icon: GuideIcon;
  text: string;
  /** The button or menu item to look for, drawn like the browser's control. */
  control?: { icon?: GuideIcon; label: string };
  /** A screenshot below the control: a small cropped button, or a full-width example. */
  image?: {
    id: GuideImageId;
    alt: string;
    /** "button": about 120px wide; "full": the card's width. */
    size: "button" | "full";
    caption?: string;
  };
};

export type InstallGuide = {
  title: string;
  /** Where the browser keeps the first button, e.g. "at the bottom". */
  intro: string;
  steps: GuideStep[];
  note?: string;
  /** No way to install here: suggest another browser. */
  unsupported?: boolean;
};

const appName = "Norman Flow";
const done: GuideStep = {
  icon: "home",
  text: `Open ${appName} from your home screen. It opens full screen, like any other app.`,
};

/** Both looks of Safari's first button: the ⋯ chip and the page-menu button. */
const moreImage = {
  id: "more-button" as const,
  alt: "The page menu button on the left of Safari’s address bar.",
  size: "button" as const,
};

function iosSafari(
  p: InstallPlatform,
  ipad: boolean,
  picked: boolean,
): InstallGuide {
  // iOS 26 moved Share into the ⋯ menu of Safari's compact tab bar.
  const moreFirst = !ipad && (p.iosVersion ?? 0) >= 26;
  // Steps picked by hand ("Show the steps for: iPhone"), or an iPhone whose
  // version we can't read: the More step for either look, or skip it.
  const moreMaybe =
    !ipad && !moreFirst && (picked || p.iosVersion === undefined);
  return {
    title: ipad ? "Add to your iPad Home Screen" : "Add to your Home Screen",
    intro: ipad
      ? "In Safari, the Share button is at the top, next to the address bar."
      : moreFirst
        ? "In Safari, start with the ⋯ button next to the address bar."
        : moreMaybe
          ? "In Safari, start with the button next to the address bar if you see one, otherwise with Share."
          : "In Safari, the Share button is in the toolbar at the bottom (or the top, if your address bar is at the top).",
    steps: [
      ...(moreFirst
        ? [
            {
              icon: "more" as const,
              text: "Tap the More button (⋯) next to the address bar. On newer iPhones it may look like this instead:",
              control: { icon: "more" as const, label: "More" },
              image: moreImage,
            },
          ]
        : moreMaybe
          ? [
              {
                icon: "more" as const,
                text: "If you see a ⋯ or this button next to the address bar, tap it first. On older iPhones, skip to Share.",
                control: { icon: "more" as const, label: "More" },
                image: moreImage,
              },
            ]
          : []),
      {
        icon: "share",
        text: "Tap Share.",
        control: { icon: "share", label: "Share" },
      },
      {
        icon: "addSquare",
        text: "Scroll down the list and tap Add to Home Screen. If you don’t see it, tap Edit Actions to add it.",
        control: { icon: "addSquare", label: "Add to Home Screen" },
      },
      {
        icon: "check",
        text: "Keep Open as Web App switched on if it’s shown, then tap Add.",
        control: { label: "Add" },
        // iPhone only: the example screenshot is of iPhone Safari's sheet.
        ...(!ipad && {
          image: {
            id: "add-sheet" as const,
            alt: "Add to Home Screen sheet with Open as Web App switched on and the Add button.",
            size: "full" as const,
            caption: "What it looks like.",
          },
        }),
      },
      done,
    ],
  };
}

const guides: Record<
  Exclude<InstallGuideId, "ios-safari" | "ipados-safari">,
  InstallGuide
> = {
  "ios-browser": {
    title: "Add to your Home Screen",
    intro:
      "Your browser can add this site to the Home Screen from its share menu.",
    steps: [
      {
        icon: "share",
        text: "Tap the Share button. In Chrome it’s in the address bar; in Edge and Firefox open the menu first.",
        control: { icon: "share", label: "Share" },
      },
      {
        icon: "addSquare",
        text: "Tap Add to Home Screen. You may need to tap More or scroll to find it.",
        control: { icon: "addSquare", label: "Add to Home Screen" },
      },
      {
        icon: "check",
        text: "Tap Add.",
        control: { label: "Add" },
      },
      done,
    ],
    note: "If you don’t see Add to Home Screen, open this page in Safari and follow the Safari steps.",
  },
  "ios-old-browser": {
    title: "Open this page in Safari",
    intro:
      "On this version of iOS, only Safari can add a web app to the Home Screen.",
    steps: [
      {
        icon: "copy",
        text: "Copy the link with the button below.",
      },
      {
        icon: "compass",
        text: "Open Safari, paste the link in the address bar and go.",
        control: { icon: "compass", label: "Safari" },
      },
      {
        icon: "share",
        text: "Tap Share, then Add to Home Screen, then Add.",
        control: { icon: "addSquare", label: "Add to Home Screen" },
      },
    ],
    unsupported: true,
  },
  "android-chrome": {
    title: "Install on Android",
    intro: "In Chrome, the menu is the ⋮ button at the top right.",
    steps: [
      {
        icon: "moreVertical",
        text: "Tap the menu button.",
        control: { icon: "moreVertical", label: "Menu" },
      },
      {
        icon: "download",
        text: "Tap Install app. On some phones it’s called Add to Home screen.",
        control: { icon: "download", label: "Install app" },
      },
      {
        icon: "check",
        text: "Tap Install to confirm.",
        control: { label: "Install" },
      },
      {
        icon: "home",
        text: `Open ${appName} from your home screen or app drawer.`,
      },
    ],
  },
  "android-samsung": {
    title: "Install in Samsung Internet",
    intro:
      "Look for the install icon in the address bar, or use the menu at the bottom right.",
    steps: [
      {
        icon: "menu",
        text: "Tap the menu button (three lines) in the bottom toolbar.",
        control: { icon: "menu", label: "Menu" },
      },
      {
        icon: "plus",
        text: "Tap Add page to, then Home screen. If an Install icon shows in the address bar, you can tap that instead.",
        control: { icon: "plus", label: "Add page to" },
      },
      {
        icon: "check",
        text: "Tap Add or Install.",
        control: { label: "Add" },
      },
      done,
    ],
  },
  "android-firefox": {
    title: "Install from Firefox",
    intro: "In Firefox, the menu is the ⋮ button next to the address bar.",
    steps: [
      {
        icon: "moreVertical",
        text: "Tap the menu button.",
        control: { icon: "moreVertical", label: "Menu" },
      },
      {
        icon: "phone",
        text: "Tap Add app to Home screen (or Install).",
        control: { icon: "phone", label: "Add app to Home screen" },
      },
      {
        icon: "check",
        text: "Tap Add.",
        control: { label: "Add" },
      },
      done,
    ],
  },
  "android-edge": {
    title: "Install from Edge",
    intro: "In Edge, the menu is the ⋯ button in the bottom toolbar.",
    steps: [
      {
        icon: "more",
        text: "Tap the menu button.",
        control: { icon: "more", label: "Menu" },
      },
      {
        icon: "phone",
        text: "Tap Add to phone (you may need to swipe the menu).",
        control: { icon: "phone", label: "Add to phone" },
      },
      {
        icon: "check",
        text: "Tap Install.",
        control: { label: "Install" },
      },
      done,
    ],
  },
  "android-opera": {
    title: "Install from Opera",
    intro: "In Opera, open the menu in the toolbar.",
    steps: [
      {
        icon: "moreVertical",
        text: "Tap the menu button.",
        control: { icon: "moreVertical", label: "Menu" },
      },
      {
        icon: "plus",
        text: "Tap Add to, then Home screen.",
        control: { icon: "plus", label: "Add to" },
      },
      {
        icon: "check",
        text: "Tap Add.",
        control: { label: "Add" },
      },
      done,
    ],
  },
  "desktop-chrome": {
    title: "Install on your computer",
    intro:
      "Chrome shows an install icon at the right end of the address bar when the app can be installed.",
    steps: [
      {
        icon: "installMonitor",
        text: "Click the install icon in the address bar.",
        control: { icon: "installMonitor", label: "Install Norman Flow" },
      },
      {
        icon: "moreVertical",
        text: "No icon? Open the ⋮ menu, then Cast, save, and share, then Install page as app.",
        control: { icon: "moreVertical", label: "Install page as app" },
      },
      {
        icon: "check",
        text: "Click Install.",
        control: { label: "Install" },
      },
      {
        icon: "appWindow",
        text: `${appName} opens in its own window. Find it later in your Start menu, Dock or app list.`,
      },
    ],
  },
  "desktop-edge": {
    title: "Install on your computer",
    intro:
      "Edge shows an App available icon in the address bar when the app can be installed.",
    steps: [
      {
        icon: "installMonitor",
        text: "Click App available in the address bar.",
        control: { icon: "installMonitor", label: "App available" },
      },
      {
        icon: "more",
        text: "No icon? Open the ⋯ menu, then Apps, then Install this site as an app.",
        control: { icon: "more", label: "Install this site as an app" },
      },
      {
        icon: "check",
        text: "Click Install.",
        control: { label: "Install" },
      },
      {
        icon: "appWindow",
        text: `${appName} opens in its own window. You can pin it to the taskbar or Start.`,
      },
    ],
  },
  "mac-safari": {
    title: "Add to your Dock",
    intro: "Safari on macOS Sonoma or later can add web apps to the Dock.",
    steps: [
      {
        icon: "share",
        text: "Choose File in the menu bar, or click the Share button in the toolbar.",
        control: { icon: "share", label: "Share" },
      },
      {
        icon: "plus",
        text: "Choose Add to Dock.",
        control: { icon: "plus", label: "Add to Dock" },
      },
      {
        icon: "check",
        text: "Click Add.",
        control: { label: "Add" },
      },
      {
        icon: "appWindow",
        text: `${appName} opens in its own window from the Dock or Launchpad.`,
      },
    ],
  },
  "in-app": {
    title: "Open in your browser to install",
    intro:
      "You’re viewing this page inside another app, which can’t install web apps.",
    steps: [
      {
        icon: "more",
        text: "Tap the app’s ⋯ or ⋮ menu and choose Open in browser (or Open in Safari or Chrome). Or copy the link below.",
        control: { icon: "external", label: "Open in browser" },
      },
      {
        icon: "globe",
        text: "In Safari or Chrome, open Norman Flow again.",
      },
      {
        icon: "download",
        text: "Then come back to Install app for the steps for that browser.",
      },
    ],
    unsupported: true,
  },
  unsupported: {
    title: "Use another browser to install",
    intro:
      "This browser can’t install web apps. You can keep using Norman Flow here, or install it from a browser that can.",
    steps: [
      {
        icon: "copy",
        text: "Copy the link with the button below.",
      },
      {
        icon: "globe",
        text: "Open it in Chrome or Edge on a computer or Android, or in Safari on an iPhone, iPad or Mac.",
      },
      {
        icon: "download",
        text: "Open Install app there for the steps.",
      },
    ],
    unsupported: true,
  },
};

/** `picked`: the person chose these steps under "Show the steps for". */
export function installGuide(
  p: InstallPlatform,
  { picked = false }: { picked?: boolean } = {},
): InstallGuide {
  if (p.guide === "ios-safari") return iosSafari(p, false, picked);
  if (p.guide === "ipados-safari") return iosSafari(p, true, picked);
  return guides[p.guide];
}

/** Why it's worth installing; shown above the steps. */
export const installBenefits = [
  "Opens full screen from your home screen, like any other app.",
  "Works offline with the data you’ve already loaded.",
  "No app store and no account needed.",
];
