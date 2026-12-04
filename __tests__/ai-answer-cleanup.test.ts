// A cut-off or raw-JSON model reply never shows as "{ "answer": …" in the chat.
import { expect, it } from "@jest/globals";
import { readAnswer } from "../src/services/aiChat";

it("keeps a normal answer", () => {
  expect(readAnswer("  Ward 4 has four.  ")).toBe("Ward 4 has four.");
});

it("unwraps a complete JSON reply", () => {
  expect(readAnswer('{"answer": "Ward 4.\\n- [[A]]", "sources": []}')).toBe("Ward 4.\n- [[A]]");
  expect(readAnswer('```json\n{"answer":"Yes."}\n```')).toBe("Yes.");
});

it("takes a complete answer field from a reply cut off later", () => {
  expect(readAnswer('{"answer": "Ward 4 has four.", "sources": ["Menu')).toBe("Ward 4 has four.");
});

it("refuses an answer that was cut off mid-sentence", () => {
  expect(readAnswer('{\n  "answer": "Ward 4 has the most roads: - [[1')).toBeUndefined();
  expect(readAnswer("")).toBeUndefined();
});
