// Feedback limits and the device's spam limit. Pure, no imports (the store
// uses it while loading).

export const feedbackLimits = {
  messageMax: 2000,
  subjectMax: 120,
  nameMax: 80,
  emailMax: 200,
  photos: 3,
  /** Wait between sends on one device. */
  waitMs: 60_000,
  /** Sends per device per day (the database also allows 10 per account). */
  perDay: 5,
} as const;

/** The device's spam limit: a minute between sends, 5 a day. */
export function sendAllowed(
  log: number[],
  now = Date.now(),
): { ok: true } | { ok: false; message: string } {
  const last = Math.max(0, ...log);
  if (now - last < feedbackLimits.waitMs) {
    const s = Math.ceil((feedbackLimits.waitMs - (now - last)) / 1000);
    return {
      ok: false,
      message: `Please wait ${s} second${s === 1 ? "" : "s"} before sending again.`,
    };
  }
  if (log.filter((t) => now - t < 86_400_000).length >= feedbackLimits.perDay)
    return {
      ok: false,
      message: "Daily limit reached on this device. Please try again tomorrow.",
    };
  return { ok: true };
}
/** Send times from the last day only (what the device keeps). */
export const recentSends = (log: unknown, now = Date.now()) =>
  Array.isArray(log)
    ? log.filter(
        (t): t is number =>
          typeof t === "number" && t <= now && now - t < 86_400_000,
      )
    : [];


/**
 * Reports this device sent in the last day (for editing and My reports),
 * newest first, 20 at most. Bad saved entries are dropped.
 */
export function recentReports<T extends { id: string; sentAt: number }>(
  saved: unknown,
  now = Date.now(),
): T[] {
  return Array.isArray(saved)
    ? (saved as T[])
        .filter(
          (r) =>
            r &&
            typeof r.id === "string" &&
            typeof r.sentAt === "number" &&
            r.sentAt <= now &&
            now - r.sentAt < 86_400_000,
        )
        .sort((a, b) => b.sentAt - a.sentAt)
        .slice(0, 20)
    : [];
}
