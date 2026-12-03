// "Was AI used to make this app?": one exact answer, offline and in the AI's
// context, never more detail and never "no AI was used".
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { buildChatContext } from "../src/analysis/chatContext";
import { faqs, suggestedFaqs } from "../src/config/faq";
import { aiUseAnswer, aiUseQuestion } from "../src/config/teamKnowledge";

const answer =
  "Yes, AI was used to help debug the app and to suggest changes to the design to make it more user-friendly.";

it("keeps the answer to exactly the team's sentence", () => {
  expect(aiUseAnswer).toBe(answer);
  expect(faqs[0]).toMatchObject({ answer, keywords: aiUseQuestion });
  expect(aiUseAnswer).not.toMatch(/\bno ai\b|not used|wasn['’]t used/i);
});

it.each([
  "was AI used to make this app?",
  "Was AI used?",
  "did you use AI?",
  "Did you use AI to build Norman Flow?",
  "did ChatGPT build this?",
  "did Claude build this?",
  "Did Gemini make this app?",
  "was this built with AI?",
  "Is this app built with AI",
  "did you guys use artificial intelligence?",
  "was artificial intelligence used to create the app?",
  "Did you use ChatGPT or Claude?",
  "is this AI-generated?",
  "Did the team use AI when making it?",
  "was chatgpt used",
])("answers “%s” with the exact sentence", (q) => {
  expect(answerQuestion(q, null).text).toBe(answer);
});

it.each([
  "Who made Norman Flow?",
  "How is V/C calculated?",
  "Does the chatbot use AI?",
  "Is AI used in the rankings?",
  "Why does the chatbot say AI unavailable?",
  "Which ward has the most crashes?",
  "What does the pegasus mean?",
])("leaves “%s” to its own answer", (q) => {
  expect(answerQuestion(q, null).text).not.toBe(answer);
});

it("isn't suggested, and the AI context and proxy say the same", () => {
  expect(suggestedFaqs(false).some((f) => f.answer === answer)).toBe(false);
  const context = buildChatContext({
    inputs: { segments: [], wards: [], traffic: [], collisions: [] } as never,
    results: null,
    dataset: "",
  });
  expect(context).toContain(`answer exactly: "${answer}"`);
  const proxy = readFileSync(join(__dirname, "../proxy/src/index.js"), "utf8");
  expect(proxy).toContain(answer);
});
