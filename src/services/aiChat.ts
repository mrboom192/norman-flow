// AI chatbot client. The device only talks to the team's proxy (see proxy/),
// which holds the model API key; no key ever lives in the app.
import { answerQuestion, type ChatData } from "../analysis/chat";
import type { Results } from "../analysis/types";

export type ChatAnswer = {
  text: string;
  /** Files, fields or pages the answer used ("How I got this"). */
  sources?: string[];
  /** "ai" from the model; "basic" from the built-in rule-based answers. */
  mode: "ai" | "basic";
  /** Rule-based source card (e.g. the ACOG table). */
  source?: string;
};

/** Public deployed proxy; optionally override for local testing or another deployment. */
export const chatProxyUrl =
  process.env.EXPO_PUBLIC_CHAT_PROXY_URL ??
  "https://norman-flow-chat.mrboom192.workers.dev/chat";

export async function askChat({
  question,
  history,
  context,
  results,
  data,
  timeoutMs = 30000,
  url = chatProxyUrl,
}: {
  question: string;
  history: { role: "user" | "bot"; text: string }[];
  context: string;
  results: Results | null;
  /** Loaded inputs and crash statistics for the built-in answers. */
  data?: ChatData;
  timeoutMs?: number;
  url?: string;
}): Promise<ChatAnswer> {
  const basic = (): ChatAnswer => {
    const previousQuestion = history
      .slice()
      .reverse()
      .find((message) => message.role === "user")?.text;
    return {
      ...answerQuestion(question, results, data, previousQuestion),
      mode: "basic",
    };
  };
  if (!url) return basic();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, history: history.slice(-6), context }),
      signal: controller.signal,
    });
    if (!response.ok) return basic();
    const body = (await response.json()) as {
      answer?: string;
      sources?: string[];
    };
    if (!body.answer?.trim()) return basic();
    return {
      // The app's copy avoids em dashes; keep model answers consistent.
      text: body.answer.trim().replace(/\s*\u2014\s*/g, ", "),
      sources: body.sources?.filter(Boolean),
      mode: "ai",
    };
  } catch {
    return basic();
  } finally {
    clearTimeout(timer);
  }
}
