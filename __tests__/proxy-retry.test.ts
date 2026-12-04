// The chat proxy retries Google's 500/503 (overloaded) twice, then tries the
// fallback model; a 429 (quota) comes straight back. Thinking is on with
// room for it in maxOutputTokens.
import { afterEach, expect, it, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { generate } = require("../proxy/src/index.js") as {
  generate: (
    key: string,
    request: object,
    wait?: (ms: number) => Promise<void>,
  ) => Promise<Response>;
};

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

function fakeGoogle(statuses: number[]) {
  const calls: { model: string; body: { generationConfig: Record<string, unknown> } }[] = [];
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      model: String(url).match(/models\/([^:]+):/)![1],
      body: JSON.parse(String(init!.body)),
    });
    const status = statuses[calls.length - 1] ?? 200;
    return new Response(status === 200 ? '{"candidates":[]}' : "{}", { status });
  }) as unknown as typeof fetch;
  return calls;
}

it("retries an overloaded model twice (0.5 s, 1.5 s) before giving up on it", async () => {
  const calls = fakeGoogle([503, 500, 200]);
  const waits: number[] = [];
  const res = await generate("k", {}, async (ms) => {
    waits.push(ms);
  });
  expect(res.status).toBe(200);
  expect(waits).toEqual([500, 1500]);
  expect(calls.map((c) => c.model)).toEqual([
    "gemini-3.1-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.1-flash-lite",
  ]);
});

it("falls back to gemini-2.5-flash when still overloaded", async () => {
  const calls = fakeGoogle([503, 503, 503, 200]);
  const res = await generate("k", {}, async () => {});
  expect(res.status).toBe(200);
  expect(calls.map((c) => c.model)).toEqual([
    "gemini-3.1-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
  ]);
  // Gemini 3 uses a thinking level, 2.5 a budget; 4096 tokens for both (room for long road lists).
  expect(calls[0].body.generationConfig).toMatchObject({
    maxOutputTokens: 4096,
    thinkingConfig: { thinkingLevel: "low" },
  });
  expect(calls[3].body.generationConfig).toMatchObject({
    maxOutputTokens: 4096,
    thinkingConfig: { thinkingBudget: 1024 },
  });
});

it("returns a 429 straight away (quota) and gives up after the fallback", async () => {
  fakeGoogle([429]);
  expect((await generate("k", {}, async () => {})).status).toBe(429);
  const calls = fakeGoogle([503, 503, 503, 503]);
  expect((await generate("k", {}, async () => {})).status).toBe(503);
  expect(calls).toHaveLength(4);
});

it("keeps the 120-word limit and the app's 30 s timeout", () => {
  expect(readFileSync("proxy/src/index.js", "utf8")).toContain("at most 120 words");
  expect(readFileSync("src/services/aiChat.ts", "utf8")).toContain("timeoutMs = 30000");
});

it("tries the fallback model straight away when the main model is 404 (not found)", async () => {
  const calls = fakeGoogle([404, 200]);
  const waits: number[] = [];
  const res = await generate("k", {}, async (ms) => {
    waits.push(ms);
  });
  expect(res.status).toBe(200);
  expect(waits).toEqual([]);
  expect(calls.map((c) => c.model)).toEqual(["gemini-3.1-flash-lite", "gemini-2.5-flash"]);
});
