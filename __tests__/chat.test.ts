import { expect, it } from "@jest/globals";
import { answerQuestion, fillFaq } from "../src/analysis/chat";
import { faqs } from "../src/config/faq";
import { askChat } from "../src/services/aiChat";

it("answers every suggested question with its own FAQ entry", () => {
  // Admin-only answers are asked as a City admin, the citizen answer as anyone else.
  for (const faq of faqs)
    expect([
      faq.question,
      answerQuestion(faq.question, null, { admin: !faq.citizenOnly }).text,
    ]).toEqual([
      faq.question,
      fillFaq(faq.answer, null),
    ]);
});

it("routes common phrasings to the intended answers", () => {
  const answer = (q: string) => answerQuestion(q, null, { admin: true }).text;
  const find = (q: string) => faqs.find((f) => f.question === q)!.answer;
  expect(answer("How do I refresh the data next year?")).toBe(
    find("How do I update the data next year?"),
  );
  expect(answer("Is V/C over 1 bad?")).toBe(
    find("What does a V/C of 1.0 mean?"),
  );
  expect(answer("Can I download an Excel file?")).toBe(
    find("How do I export the rankings?"),
  );
});

it("keeps every suggested question unique", () => {
  expect(new Set(faqs.map((f) => f.question)).size).toBe(faqs.length);
});

it.each(["What's your logo?", "Why a pegasus?"])(
  "explains the logo in three sentences offline for %s",
  (question) => {
    const { text } = answerQuestion(question, null);
    expect(text.match(/[.!?]/g)).toHaveLength(3);
    expect(text).toMatch(/winged horse.*Boomer and Sooner/);
    expect(text).toMatch(/wings.*traffic moving smoothly/);
    expect(text).toMatch(/wheat stalk.*agricultural heritage.*prairie roots/);
  },
);

it("goes into detail when asked directly or in an offline follow-up", async () => {
  const { text } = answerQuestion("Tell me more about the logo", null);
  expect(text).toContain(
    "pull the Sooner Schooner at the University of Oklahoma",
  );
  expect(text).toContain("where our team studies");
  await expect(
    askChat({
      question: "Can you tell me more?",
      history: [
        { role: "user", text: "Why a pegasus?" },
        { role: "bot", text: answerQuestion("Why a pegasus?", null).text },
      ],
      context: "",
      results: null,
      url: "",
    }),
  ).resolves.toMatchObject({ text, mode: "basic" });
});
