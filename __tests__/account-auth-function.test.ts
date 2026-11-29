// The "account-auth" Supabase Edge Function, run in Jest with a fake Deno and
// a fake Supabase (no network): username sign-in, links and resets, and that
// no response ever contains an email.
import { beforeAll, beforeEach, expect, it, jest } from "@jest/globals";

type Handler = (request: Request) => Promise<Response>;
let handler: Handler;
const requests: { url: string; body: string; headers: Headers }[] = [];

beforeAll(() => {
  const env: Record<string, string> = {
    SUPABASE_URL: "https://project.example.test",
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_TEST" }),
  };
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (k: string) => env[k] },
    serve: (h: Handler) => {
      handler = h;
    },
  };
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? "");
    requests.push({ url, body, headers: new Headers(init?.headers) });
    if (url.endsWith("/rest/v1/rpc/email_for_username")) {
      const { wanted } = JSON.parse(body);
      return new Response(
        JSON.stringify(wanted === "chloe_li" ? "chloe@example.test" : null),
        { status: 200 },
      );
    }
    if (url.includes("/auth/v1/token")) {
      const { email, password } = JSON.parse(body);
      return email === "chloe@example.test" && password === "correct-horse"
        ? new Response(
            JSON.stringify({
              access_token: "A",
              refresh_token: "R",
              user: { email },
            }),
            { status: 200 },
          )
        : new Response(JSON.stringify({ msg: "Invalid login credentials" }), {
            status: 400,
          });
    }
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  jest.isolateModules(() => {
    require("../supabase/functions/account-auth/index.ts");
  });
});

beforeEach(() => {
  requests.length = 0;
});

const call = async (body: Record<string, string>) => {
  const response = await handler(
    new Request("https://project.example.test/functions/v1/account-auth", {
      method: "POST",
      headers: {
        apikey: "sb_publishable_TEST",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    }),
  );
  const text = await response.text();
  expect(text).not.toContain("@"); // never an email in a response
  return { status: response.status, body: JSON.parse(text) };
};

it("signs in with a username and password, returning only tokens", async () => {
  const result = await call({
    action: "password",
    identifier: "chloe_li",
    password: "correct-horse",
  });
  expect(result).toEqual({
    status: 200,
    body: { access_token: "A", refresh_token: "R" },
  });
  // Looked up with the secret key; signed in with the app's public key.
  expect(requests[0].headers.get("apikey")).toBe("sb_secret_TEST");
  expect(requests[1].headers.get("apikey")).toBe("sb_publishable_TEST");
});

it("answers a wrong password and an unknown username the same way", async () => {
  const wrong = await call({
    action: "password",
    identifier: "chloe_li",
    password: "nope-nope",
  });
  const unknown = await call({
    action: "password",
    identifier: "nobody_here",
    password: "correct-horse",
  });
  expect(wrong).toEqual({ status: 400, body: { error: "invalid" } });
  expect(unknown).toEqual(wrong);
});

it("sends links and resets to the account's email and always answers ok", async () => {
  for (const action of ["link", "reset"]) {
    const known = await call({
      action,
      identifier: "chloe_li",
      redirectTo: "https://normanflow.netlify.app/menu",
    });
    const unknown = await call({ action, identifier: "nobody_here" });
    expect(known).toEqual({ status: 200, body: { ok: true } });
    expect(unknown).toEqual(known);
  }
  const sent = requests.filter((r) => r.url.includes("/auth/v1/"));
  expect(sent.map((r) => r.url)).toEqual([
    "https://project.example.test/auth/v1/otp?redirect_to=https%3A%2F%2Fnormanflow.netlify.app%2Fmenu",
    "https://project.example.test/auth/v1/recover?redirect_to=https%3A%2F%2Fnormanflow.netlify.app%2Fmenu",
  ]);
  expect(JSON.parse(sent[0].body)).toEqual({
    email: "chloe@example.test",
    create_user: false,
  });
});
