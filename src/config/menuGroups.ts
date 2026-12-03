// The Menu's list: one row per group, each opening its own page
// (/section/<id>), or a page of its own (Notes on the data, Account). The
// summary is the one "•"-separated line under the title. Items are assigned
// to a group by `section` in src/components/MenuScreen.tsx.
export type MenuGroupId =
  | "inbox"
  | "findings"
  | "how-it-works"
  | "crashes"
  | "data"
  | "update"
  | "recommendations"
  | "feedback"
  | "reports"
  | "settings"
  | "help"
  | "about"
  | "account";

export type MenuGroup = {
  id: MenuGroupId;
  /** Also the `section` name of its items. */
  title: string;
  summary: string;
  /** Opens this page directly instead of a group page. */
  href?:
    | "/about/recommendations"
    | "/account"
    | "/feedback"
    | "/inbox"
    | "/reports";
  /** Shown only to City admins (the inbox, Update data). */
  adminOnly?: boolean;
};

export const menuGroups: readonly MenuGroup[] = [
  {
    id: "inbox",
    title: "Inbox",
    summary: "Feedback sent to the City",
    href: "/inbox",
    adminOnly: true,
  },
  {
    id: "findings",
    title: "Findings",
    summary: "Key findings • Watch list • Year by year",
  },
  {
    id: "how-it-works",
    title: "How it works",
    summary: "How a score is calculated • Glossary",
  },
  {
    id: "crashes",
    title: "Crashes",
    summary: "Crash data • Crash reasons • When and where crashes happen",
  },
  {
    id: "data",
    title: "Data",
    summary: "Data in this analysis • Sources • City maps",
  },
  {
    id: "update",
    title: "Update data",
    summary: "Add new data • Saved versions • Restore",
    adminOnly: true,
  },
  {
    id: "recommendations",
    title: "Our ideas: improving the data",
    summary: "A few points on better data behind the lists",
    href: "/about/recommendations",
  },
  {
    id: "feedback",
    title: "Send feedback to the City",
    summary: "A road problem, a signal or this app’s data",
    href: "/feedback",
  },
  {
    // Signed in, or after this device sent a report.
    id: "reports",
    title: "My reports",
    summary: "Feedback you sent · edit for 20 minutes",
    href: "/reports",
  },
  {
    id: "settings",
    title: "Settings",
    summary: "App color • Font • Text size",
  },
  { id: "help", title: "Help", summary: "Tours • Chatbot tips" },
  { id: "about", title: "About", summary: "Team • Version • Landing page" },
  {
    id: "account",
    title: "Account",
    summary: "Username • Name • Password",
    href: "/account",
  },
];

/** The Update data page's three groups, in order. */
export const updateGroups = ["Update", "Saved versions", "Start over"] as const;

export const menuGroup = (id: string | undefined) =>
  menuGroups.find((g) => g.id === id);
