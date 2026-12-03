



// The chatbot's quick question list in basic (offline) mode: who made the
// app, the logo, V/C, ranks, adding and restoring data, the watch line,
// feedback, admin tools, the Excel tool, the landing page and the things it
// must refuse. Each answer must be on topic. The same list was run against
// the AI proxy with the context built here (see AGENTS.md).
import { beforeAll, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerQuestion } from "../src/analysis/chat";
import { buildChatContext } from "../src/analysis/chatContext";
import { runPipeline } from "../src/analysis/pipeline";
import { logoFaq, suggestedFaqs, teamFaq } from "../src/config/faq";
import { team } from "../src/config/insightPages";
import { teamAnswer } from "../src/config/teamKnowledge";
import {
  crashLayer,
  rankingsName,
  segmentLayer,
  wardLayer,
} from "../src/analysis/prepared";
import type { Results } from "../src/analysis/types";
import { parseFile } from "../src/services/files";
import { combine, type DatasetFile } from "../src/store/useFlow";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

let base: DatasetFile[];
let results: Results;
beforeAll(async () => {
  base = await Promise.all(
    [rankingsName, segmentLayer, wardLayer, crashLayer].map(async (name) => ({
      ...(await parseFile({
        name,
        bytes: new Uint8Array(
          readFileSync(join(__dirname, "../assets/data/base", name)),
        ),
      })),
      source: "base" as const,
    })),
  );
  results = runPipeline(combine(base));
});


// The quick question list (basic, offline mode). Each must get its own,
// on-topic answer; the same list was run against the AI proxy (see AGENTS.md).

const ask = (q: string, admin: boolean) =>
  answerQuestion(q, results, { inputs: combine(base), admin }).text;

const list: [string, RegExp, boolean?][] = [
  ["who made this app", /LINGGO Analytics & Consulting/],
  ["who are the creators", /LINGGO Analytics & Consulting/],
  ["Who are the app creators?", /LINGGO Analytics & Consulting/],
  ["where do i find the creators of this app?", /Menu → About → About Norman Flow/],
  ["what is LINGGO", /Chloé Li, Mariazucena \(Susi\) Gonzalez and Nicole Nguyen/],
  ["who built Norman Flow?", /LINGGO/],
  ["who are you guys", /LINGGO/],
  ["why a pegasus", /pegasus/],
  ["what is V/C", /LOS E capacity/],
  ["what's #1 in Ward 7", /Lindsey St · Berry Rd → Jenkins Ave/],
  ["why is Lindsey St over capacity", /18,075 ÷ 17,100 = 1\.06/],
  ["how is the combined score calculated", /V\/C rank \+ collision rank/],
  ["where do I add new data", /Add new data & re-rank/, true],
  ["where do I add new data", /City of Norman staff/, false],
  ["how do I restore the original rankings", /Restore official rankings/, true],
  ["how do I restore the original rankings", /City of Norman staff[^]*Restore official rankings/, false],
  ["what is the watch line", /watch line is V\/C 0\.80/],
  ["how do I send feedback to the City", /Send feedback to the City/],
  ["what can admins do", /Inbox[^]*watch line[^]*Finalize data/],
  ["how do I email a report from the inbox", /Pass it along: Email opens your own email app/],
  ["where is the Excel tool", /Menu → Update data → Excel tool/, true],
  ["where is the Excel tool", /Excel tool is the team’s macro-enabled workbook/, false],
  ["what is the landing page", /\/landing[^]*24 ranked lists/],
  ["do you recommend projects", /^No\. Norman Flow ranks and explains/],
  ["what causes crashes on Main St", /not to analyze or guess the cause/],
  ["what is Power BI used for", /Power BI dashboard/],
  ["what is Google My Maps used for", /Google My Maps/],
  ["what is the Colab notebook", /Python notebook/],
  ["what is the match distance", /150 meters \(about 490 feet\)/],
  ["who uses this app", /City staff and council members[^]*residents[^]*City admins/],
  ["what doesn't the app do", /doesn’t recommend[^]*why crashes happen[^]*severity/],
  ["how do I edit my report", /edit it for 20 minutes/],
  ["can I save versions", /Saved versions/, true],
  ["how severe are the crashes", /doesn’t analyze crash severity/],
];

// Object rows: a 2-item row would make Jest read the third parameter as `done`.
it.each(list.map(([q, expected, admin]) => ({ q, expected, admin })))(
  "$q → on topic",
  ({ q, expected, admin }) => {
  for (const a of admin === undefined ? [true, false] : [admin]) {
    const text = ask(q, a);
    expect([q, a, text]).toEqual([q, a, expect.stringMatching(expected)]);
    expect(text).not.toMatch(/don’t know that one|not sure about that/);
  }
  },
);

it("answers who made the app before the logo, and the logo never claims the makers", () => {
  for (const q of ["who created you", "who made the logo app", "who designed this app", "creators of norman flow", "who built it"])
    expect(ask(q, false)).toBe(teamAnswer);
  for (const q of ["who made this app", "creator", "who built the app", "made by", "the team that built it"])
    expect(logoFaq.keywords.test(q)).toBe(false);
  expect(ask("what does the wheat stalk mean", false)).toMatch(/wheat/i);
  // "the team's" suggested watch line isn't a question about the team.
  expect(teamFaq.keywords.test("what is the team’s suggested watch line")).toBe(false);
  // No emails or phone numbers in the answer.
  for (const m of team.members) {
    expect(teamAnswer).not.toContain(m.email);
    expect(teamAnswer).not.toContain(m.phone);
  }
});

it("never suggests the password question, but still answers it", () => {
  for (const admin of [true, false])
    expect(suggestedFaqs(admin).map((f) => f.question)).not.toContain("Can you see my password?");
  expect(ask("Can you see my password?", false)).toMatch(/password is private/i);
  const chat = readFileSync(join(__dirname, "../src/app/(tabs)/chat.tsx"), "utf8");
  const questions = readFileSync(join(__dirname, "../src/components/ChatQuestions.tsx"), "utf8");
  expect(chat).toMatch(/suggestedFaqs\(/);
  expect(questions).toMatch(/suggestedFaqs\(/);
  expect(`${chat}${questions}`).not.toMatch(/\bfaqsFor\(|import \{ faqs \}/);
});

it("gives the AI a TEAM section and the app's purpose, tools, admin tools and limits, without team contact details", () => {
  for (const admin of [true, false]) {
    const ctx = buildChatContext({ inputs: combine(base), results, dataset: "x", admin });
    expect(ctx).toMatch(/TEAM \(who made the app\): LINGGO Analytics & Consulting/);
    expect(ctx).toMatch(/Who uses it: City staff and council members/);
    expect(ctx).toMatch(/Power BI/);
    expect(ctx).toMatch(/Google My Maps/);
    expect(ctx).toMatch(/\/landing/);
    expect(ctx).toMatch(/150 meters \(about 490 feet\)/);
    expect(ctx).toMatch(/Download PDF and Export CSV/);
    expect(ctx).toMatch(/What it does NOT do/);
    for (const m of team.members) {
      expect(ctx).not.toContain(m.email);
      expect(ctx).not.toContain(m.phone);
    }
  }
  const proxy = readFileSync(join(__dirname, "../proxy/src/index.js"), "utf8");
  expect(proxy).toMatch(/never for who made the app/);
  expect(proxy).toMatch(/TEAM section/);
});
