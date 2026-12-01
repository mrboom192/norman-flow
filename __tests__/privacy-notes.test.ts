// The privacy note about accounts, word for word, wherever it appears, and
// the chatbot's answer to "can you see my password?".
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { answerQuestion } from "../src/analysis/chat";
import { appGuideText } from "../src/config/appGuide";
import { faqs } from "../src/config/faq";
import { privacyFull, privacyShort } from "../src/config/privacy";
import { feedbackContactNote } from "../src/services/feedback";

const read = (p: string) => readFileSync(p, "utf8");

it("uses the team's wording", () => {
  expect(privacyFull.replace(/’/g, "'")).toBe(
    "Your password is private. We can't see your password. It's scrambled before it's saved, so no one, including our team, can read it. We can see your username, email, name, and when you signed up and last signed in.",
  );
  expect(privacyShort.replace(/’/g, "'")).toBe(
    "We can't see your password. We can see your username and email.",
  );
  expect(feedbackContactNote).toBe(
    "If you add your name or email, City admins can see them with your report so they can reply.",
  );
});

it("answers “can you see my password?” in the FAQ and the chatbot", () => {
  expect(faqs.find((f) => f.question === "Can you see my password?")?.answer).toBe(
    privacyFull,
  );
  for (const q of [
    "Can you see my password?",
    "can you see my password?",
    "Is my password safe?",
    "Do you store my password?",
  ])
    expect([q, answerQuestion(q, null).text]).toEqual([q, privacyFull]);
  // The AI gets the same note through the app guide.
  expect(appGuideText()).toContain(privacyFull);
});

it("shows the notes on sign-in, create account, the account page and feedback", () => {
  const sheets = read("src/components/AccountSheets.tsx");
  // Under the sign-in form and under the create-account password.
  expect(sheets.match(/<PrivacyNote text=\{privacyShort\} \/>/g)).toHaveLength(2);
  const account = read("src/app/account.tsx");
  expect(account).toMatch(/<PrivacyNote text=\{privacyFull\} card \/>[\s\S]*title="Sign out"/);
  expect(read("src/app/feedback.tsx")).toContain(
    "<PrivacyNote text={feedbackContactNote} />",
  );
  // Muted text with a lock icon: reassuring, no warning colors.
  const note = read("src/components/RecentAccounts.tsx");
  const body = note.slice(note.indexOf("export function PrivacyNote"));
  expect(body).toMatch(/<Lock /);
  expect(body).toMatch(/<T muted/);
  expect(body).not.toMatch(/danger|notice|warning|orange|red/i);
});
