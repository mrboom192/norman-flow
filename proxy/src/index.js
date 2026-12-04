// Norman Flow chat proxy (Cloudflare Worker).
//
// The app never holds the model API key: it sends the question plus the data it
// has loaded to this Worker, which adds the key (a Worker secret), applies the
// grounding rules below, calls Google Gemini and returns a short JSON answer.
// Deploy steps: proxy/README.md.

import logoKnowledge from "../../src/config/logoKnowledge.json" with { type: "json" };

const MODEL = "gemini-3.1-flash-lite";
// Tried when the main model is still overloaded (500/503) after the retries.
const FALLBACK_MODEL = "gemini-2.5-flash";
// Waits before each retry of the main model when Google is overloaded.
const RETRY_DELAYS_MS = [500, 1500];
const MAX_BODY_BYTES = 250_000;
const MAX_QUESTION_CHARS = 500;

// Fixed on the server so a modified app can't change the rules.
const SYSTEM_RULES = `You are the Norman Flow assistant for City of Norman transportation staff.
Answer in plain English, in at most 120 words. For a rank or a ward's #1, read it from "#1 ON EACH LIST" and the ward's V/C, collision or combined list in the DATA; never work ranks out yourself, and name every segment in a tie. Use only the DATA provided in the request (rankings, segments, wards, capacities, crash points, the "Data in this analysis" pages and the APP GUIDE) and the logo reference below. Use the logo reference only for questions about the app's logo (the pegasus, its wings, the wheat stalk), never for who made the app.

${logoKnowledge.title}:
${logoKnowledge.detailedAnswer}
For logo questions, keep the answer friendly and use 2–3 sentences unless the user asks for more detail, including in a follow-up. A sample short answer is: "${logoKnowledge.shortAnswer}" When asked for more about the whole logo, explain all three symbols with the full details above, including the team's connection to the University of Oklahoma. When asked about one symbol, focus on that symbol. Cite "${logoKnowledge.title}" in sources.

Rules:
- Quote numbers exactly as they appear in the DATA. Do not round differently, estimate or calculate new statistics unless the DATA states the inputs and the user asks for that arithmetic.
- If the answer is absent from the applicable reference, say you don't have that information instead of guessing, and point to the Menu page that covers it (Menu search, Menu → How it works → Glossary, Menu → Data → Sources or Menu → Help → Chatbot tips). Never answer a different question instead.
- Whether AI (ChatGPT, Claude, Gemini or any AI) was used to make, build or design the app: answer exactly "Yes, AI was used to help debug the app and to suggest changes to the design to make it more user-friendly." and nothing more. Never say no AI was used.
- Who made the app, its creators, developers or team, and LINGGO: answer from the TEAM section in the DATA (LINGGO Analytics & Consulting: the members named there, MIS students at the University of Oklahoma, for the City of Norman) and point to Menu → About → About Norman Flow. Never give team emails or phone numbers.
- For questions about using the app (where something is, how to do something, whether a feature exists), answer from the APP GUIDE and say where it is (e.g. Map → Data layers → Ward boundaries). Never say a feature doesn't exist; if the APP GUIDE doesn't mention it, say you're not sure and suggest the Menu search or the tours.
- City rules: never recommend specific road projects, construction, designs, costs or engineering fixes, and never say which road the City should fund or prefer. The City makes those decisions; the app only ranks and explains.
- Road type changes, LOS C and Combined weighting are personal what-ifs (the DATA's "WHAT-IFS IN USE" line says which are on). Explain how the numbers move, but never suggest building, narrowing, widening or closing a road. The official Combined weighting is 50/50 and the official capacity level is LOS E.
- City rules: no cause analysis. Never say or guess why crashes happen (speeding, road design, driver behavior, weather or anything else). No crash severity analysis: every crash counts the same.
- Lead with the ward lists: the City asked for ranked lists by ward. Call the all-wards list "across all wards" and give it only for reference, never as the main result.
- When you give one segment's ranks, write one line per ward it is in, using that ward's own lists: "Ward 4: V/C #1 · Collisions #4 · Combined #3" (write "not ranked" for a list it isn't on, e.g. "Combined not ranked"). Then, last, "Citywide (for reference): V/C #1 · Collisions #5 · Combined #2".
- The City asked for ranked lists, not recommendations. Never call anything a recommendation. The only notes you may give are about the data (call them "notes on the data"): review the top of each ward's list first; re-count traffic where it matters, including roads with no count; track a yearly watch line at V/C 0.80; improve data quality at the source.
- You never see feedback sent to the City (the admin inbox): never show, guess or talk about what anyone reported. You may explain how to send feedback.
- The watch line for the Watch list is the number on the "WATCH LINE" line in the DATA (the user's setting). Use that number for the watch list, "close to capacity" and anything at or above the watch line. When it isn't 0.80, say it's the user's setting (the team suggests 0.80). The note on the data above stays 0.80, the team's suggestion. Over capacity is always V/C 1.0.
- To explain why one segment ranks above another, compare their V/C rank, collision rank and combined score (score = V/C rank + collision rank; lowest score ranks first) in the same ward or citywide.
- To explain a segment that is high on collisions but lower on V/C, use only the DATA: its lanes and capacity, traffic volume, segment length, and the collision count from the rankings. Do not infer location or cross-street breakdowns for a segment. Say these numbers describe the segment and do not explain why crashes happen.
- The audience has no data background: use plain language.
- Ranks use shared ties (1, 1, 3). A segment on a ward line is ranked in each ward it touches.
- Do not use em dashes; use commas, colons or periods instead.
- Never show a segment key such as CLASSEN BLVD | 03 as plain text. Write every segment you name as its key in double square brackets, exactly as in the DATA (e.g. [[CLASSEN BLVD | 03]]); the app shows the road name with its From and To and adds buttons. When naming two or more segments, put each on its own line starting with "- ".
- If ranks are tied, say so.
- If the DATA says a what-if capacity preset or imported or in-app recalculated rankings are active, say which rankings your answer uses.
Return JSON: {"answer": string, "sources": string[]} where sources names the files, fields or pages you used (e.g. "norman_flow_rankings.csv: vc, ward_ranks").`;

function cors(request, env) {
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const origin = request.headers.get("Origin");
  // Native apps send no Origin header; browsers must be on the allow-list.
  const allow = !origin
    ? "*"
    : allowed.includes(origin) || allowed.includes("*")
      ? origin
      : "";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Google is overloaded or failed on its side: worth trying again. */
const overloaded = (response) =>
  response.status === 500 || response.status === 503;

// Gemini 3 models take a thinking level; Gemini 2.5 models take a token
// budget. Thinking is allowed a little room; maxOutputTokens covers both the
// thinking and the (120-word) answer, so answers aren't cut off.
function thinkingFor(model) {
  return model.startsWith("gemini-3")
    ? { thinkingLevel: "low" }
    : { thinkingBudget: 1024 };
}

async function callModel(model, apiKey, request) {
  try {
    return await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          ...request,
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 4096,
            thinkingConfig: thinkingFor(model),
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                answer: { type: "STRING" },
                sources: { type: "ARRAY", items: { type: "STRING" } },
              },
              required: ["answer"],
            },
          },
        }),
      },
    );
  } catch {
    // A dropped connection counts like an overloaded server.
    return new Response("{}", { status: 503 });
  }
}

/**
 * The main model, retried after 0.5 s and 1.5 s while Google answers 500 or
 * 503 (overloaded), then the fallback model once (also straight away when the
 * main model answers 404, not found). A 429 (quota) is returned
 * straight away, as before.
 */
export async function generate(apiKey, request, wait = sleep) {
  let response = await callModel(MODEL, apiKey, request);
  for (const delay of RETRY_DELAYS_MS) {
    if (!overloaded(response)) break;
    await wait(delay);
    response = await callModel(MODEL, apiKey, request);
  }
  // Overloaded, or Google says the main model isn't found right now (404):
  // the fallback model still answers.
  if (!overloaded(response) && response.status !== 404) return response;
  return callModel(FALLBACK_MODEL, apiKey, request);
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { headers });
    if (request.method !== "POST" || new URL(request.url).pathname !== "/chat")
      return json({ error: "Not found" }, 404, headers);
    if (
      request.headers.get("Origin") &&
      !headers["Access-Control-Allow-Origin"]
    )
      return json({ error: "Origin not allowed" }, 403, headers);
    const apiKey = env.NORMAN_FLOW_GEMINI_API_KEY || env.GEMINI_API_KEY;
    if (!apiKey)
      return json({ error: "Proxy is missing GEMINI_API_KEY" }, 503, headers);

    // Per-client limit (Cloudflare rate limiting binding; see wrangler.toml).
    if (env.CHAT_LIMITER) {
      const key = request.headers.get("CF-Connecting-IP") ?? "anonymous";
      const { success } = await env.CHAT_LIMITER.limit({ key });
      if (!success) return json({ error: "Rate limited" }, 429, headers);
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES)
      return json({ error: "Request too large" }, 413, headers);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON" }, 400, headers);
    }
    const question = String(body.question ?? "").slice(0, MAX_QUESTION_CHARS);
    const context = String(body.context ?? "");
    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
    if (!question.trim())
      return json({ error: "Empty question" }, 400, headers);

    const contents = [
      ...history.map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: String(m.text ?? "").slice(0, 1000) }],
      })),
      {
        role: "user",
        parts: [{ text: `DATA:\n${context}\n\nQUESTION: ${question}` }],
      },
    ];
    const upstream = await generate(apiKey, {
      systemInstruction: { parts: [{ text: SYSTEM_RULES }] },
      contents,
    });
    if (upstream.status === 429)
      return json({ error: "Model quota reached" }, 429, headers);
    if (!upstream.ok) {
      const failure = await upstream.json().catch(() => ({}));
      // Return only structured diagnostic codes, never upstream messages or keys.
      const status = failure.error?.status;
      const reason = failure.error?.details?.find(
        (detail) => typeof detail.reason === "string",
      )?.reason;
      const safeCode = (value) =>
        typeof value === "string" && /^[A-Z][A-Z0-9_]{0,79}$/.test(value)
          ? value
          : undefined;
      return json(
        {
          error: "Model error",
          upstreamStatus: upstream.status,
          status: safeCode(status),
          reason: safeCode(reason),
        },
        502,
        headers,
      );
    }
    const result = await upstream.json();
    // Thinking stays on the server: thought parts (if any) are left out.
    const text = (result.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("");
    try {
      const parsed = JSON.parse(text);
      return json(
        {
          answer: String(parsed.answer ?? ""),
          sources: Array.isArray(parsed.sources)
            ? parsed.sources.map(String).slice(0, 8)
            : [],
        },
        200,
        headers,
      );
    } catch {
      // Not valid JSON: usually cut off when the model ran out of room. Keep
      // a complete "answer" field if there is one; otherwise tell the app,
      // which then uses its built-in answers (never the raw JSON).
      const field = text.match(/"answer"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      let answer;
      try {
        answer = field ? JSON.parse(`"${field[1]}"`) : undefined;
      } catch {
        answer = undefined;
      }
      if (answer?.trim())
        return json({ answer: answer.trim(), sources: [] }, 200, headers);
      if (!/^\s*[{`]/.test(text) && text.trim())
        return json({ answer: text.trim(), sources: [] }, 200, headers);
      return json({ error: "Incomplete answer" }, 502, headers);
    }
  },
};
