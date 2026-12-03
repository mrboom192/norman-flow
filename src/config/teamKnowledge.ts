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

/** "Was AI used to make this app?": the team's exact answer, nothing more. */
export const aiUseAnswer =
  "Yes, AI was used to help debug the app and to suggest changes to the design to make it more user-friendly.";

const aiWord = String.raw`(?:\bai\b|\ba\.i\.|chat ?gpt|\bclaude\b|\bgemini\b|artificial intelligence)`;
const madeVerb = String.raw`(?:make|made|build|built|create|created|write|wrote|written|code|coded|develop|developed|design|designed|program|programmed)`;
const theApp = String.raw`(?:this|it|the app|this app|the site|the website|norman flow|your app|you)`;
/**
 * "Was AI used to make this app?", "Did you use AI?", "Did ChatGPT / Claude
 * build this?", "built with AI". Not "How does the chatbot's AI work?".
 */
export const aiUseQuestion = new RegExp(
  [
    String.raw`\b(?:did|do|have|has)\s+(?:you|y['’]?all|you guys|the team|they|your team|linggo)\b[^?]*\b(?:use|used|using)\b[^?]*${aiWord}`,
    String.raw`${aiWord}[^?]*\b(?:was|were|been|being)?\s*used\b`,
    String.raw`\bused?\s+${aiWord}\s+(?:to|for|in|when)\b`,
    String.raw`${aiWord}[^?]{0,40}\b${madeVerb}\b(?:\s+${theApp}\b|\s*\??\s*$)`,
    String.raw`\b${madeVerb}\s+(?:with|using|by|in|through)\s+(?:the help of\s+)?${aiWord}`,
    String.raw`${aiWord}[- ](?:generated|built|made|written|coded)\b`,
  ]
    .join("|")
    // Questions about the chatbot's own AI or the rankings aren't about how
    // the app was made.
    .replace(/^/, String.raw`^(?![^?]*\b(?:chatbot|chat bot|answers?|rank|ranks|ranking|rankings|scores?|unavailable)\b)[\s\S]*?(?:`)
    .concat(")"),
  "i",
);

/** The team section of the AI's context. */
export function teamContext() {
  return [
    `AI USE: if asked whether AI (ChatGPT, Claude, Gemini or any AI) was used to make, build or design the app, answer exactly: "${aiUseAnswer}" Say nothing more, and never say no AI was used.`,
    `TEAM (who made the app): ${teamName}. Members: ${team.members.map((m) => m.name).join(", ")} (Mariazucena also goes by Susi). MIS students at the University of Oklahoma (${team.course}), who built Norman Flow for the City of Norman. For "who made / who are the creators / who is LINGGO" questions, answer from this section, not the logo. Don't give emails or phone numbers; point to ${teamPage}.`,
  ].join("\n");
}
