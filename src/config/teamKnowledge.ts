// Who made Norman Flow, for the chatbot (the offline answer and the AI's
// TEAM section). Names only: no emails or phone numbers here; the About
// page has the team's contact details.
import { team } from "./insightPages";

export const teamName = "LINGGO Analytics & Consulting";
/** Where the team's page is in the app. */
export const teamPage = "Menu → About → About Norman Flow";

export const teamAnswer = `Norman Flow was made by ${teamName}: Chloé Li, Mariazucena (Susi) Gonzalez and Nicole Nguyen, MIS students at the University of Oklahoma, for the City of Norman. ${teamPage} has more about us.`;

/** "Who made this app?", "creators", "LINGGO", "about us"… (checked before the logo). */
export const teamQuestion =
  /\bwho\b[^?]*\b(?:made|makes|make|built|builds|build|created|creates|create|designed|design|developed|develop|behind|wrote|coded|programmed)\b|\b(?:creators?|makers?|developers?|designers?|authors?|builders?)\b|\blinggo\b|\babout us\b|\bwho are (?:you guys|y['’]?all|you all|the people)\b|\b(?:your|the|app|project|norman flow)\s+team\b(?!['’]s)|\bwho(?:['’]s| is| are)? on (?:the|your) team\b|\bwhich team\b/i;

/** The team section of the AI's context. */
export function teamContext() {
  return [
    `TEAM (who made the app): ${teamName}. Members: ${team.members.map((m) => m.name).join(", ")} (Mariazucena also goes by Susi). MIS students at the University of Oklahoma (${team.course}), who built Norman Flow for the City of Norman. For "who made / who are the creators / who is LINGGO" questions, answer from this section, not the logo. Don't give emails or phone numbers; point to ${teamPage}.`,
  ].join("\n");
}
