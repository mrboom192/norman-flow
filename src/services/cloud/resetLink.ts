// Wording and link checks for the website's /reset-password page.

export const resetText = {
  done: "Password changed. You can now sign in anywhere: this website, the installed app, or another device.",
  expired:
    "This reset link has expired or was already used. Send yourself a new one.",
  newSent:
    "If that account exists, we emailed it a new link. Open it within an hour.",
};

/** Whether the page address carries an error from Supabase (expired link). */
export function linkError(href: string) {
  const url = new URL(href, "https://x.invalid");
  const params = new URLSearchParams(
    `${url.search.slice(1)}&${url.hash.slice(1)}`,
  );
  return Boolean(
    params.get("error") ||
      params.get("error_code") ||
      params.get("error_description"),
  );
}

