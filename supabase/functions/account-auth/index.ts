// Norman Flow: sign-in with a username (Supabase Edge Function "account-auth").
//
// The app only calls this when someone types a username instead of an email.
// It looks up the account's email here, on the server, and never sends that
// email back, so usernames can't be used to find emails.
//
//   { action: "password", identifier, password } → session tokens, or the
//      same "invalid" answer whether the username or the password was wrong.
//   { action: "link", identifier, redirectTo }   → always { ok: true }
//   { action: "reset", identifier, redirectTo }  → always { ok: true }
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor,
// name it account-auth, paste this file, deploy, then turn OFF "Verify JWT"
// for it (the app calls it with the publishable key, which isn't a JWT).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const url = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");

/** The server's secret key: the legacy service_role key or a new sb_secret_ key. */
function secretKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS") ?? "";
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === "string") return parsed;
    const first = Object.values(parsed ?? {})[0];
    if (typeof first === "string") return first;
  } catch {
    // Not JSON: a single key.
  }
  return raw;
}

/** Headers for a key: new sb_ keys go in apikey only, JWT keys also as Bearer. */
function keyHeaders(key: string): Record<string, string> {
  return key.startsWith("ey")
    ? { apikey: key, Authorization: `Bearer ${key}` }
    : { apikey: key };
}

async function emailFor(identifier: string): Promise<string | null> {
  const id = identifier.trim();
  if (id.includes("@")) return id;
  if (!/^[A-Za-z0-9_]{3,20}$/.test(id)) return null;
  const response = await fetch(`${url}/rest/v1/rpc/email_for_username`, {
    method: "POST",
    headers: { ...keyHeaders(secretKey()), "Content-Type": "application/json" },
    body: JSON.stringify({ wanted: id }),
  });
  if (!response.ok) return null;
  const email = await response.json();
  return typeof email === "string" && email ? email : null;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "method" }, 405);
  // Auth calls use the app's own public key, as if the app made them.
  const appKey =
    request.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  let body: Record<string, string>;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const { action, identifier = "", password = "", redirectTo = "" } = body;
  const email = await emailFor(String(identifier));
  const forwarded = request.headers.get("x-forwarded-for");
  const authHeaders = {
    ...keyHeaders(appKey),
    "Content-Type": "application/json",
    ...(forwarded ? { "X-Forwarded-For": forwarded } : {}),
  };
  const redirect = redirectTo
    ? `?redirect_to=${encodeURIComponent(String(redirectTo))}`
    : "";

  if (action === "password") {
    if (!email || !password) return json({ error: "invalid" }, 400);
    const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.access_token) {
      // Unconfirmed accounts get their own hint; everything else is generic.
      const unconfirmed = /not confirmed/i.test(
        String(result.msg ?? result.error_description ?? result.message ?? ""),
      );
      return json({ error: unconfirmed ? "unconfirmed" : "invalid" }, 400);
    }
    return json({
      access_token: result.access_token,
      refresh_token: result.refresh_token,
    });
  }

  if (action === "link" || action === "reset") {
    if (email) {
      await fetch(
        `${url}/auth/v1/${action === "link" ? "otp" : "recover"}${redirect}`,
        {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify(
            action === "link" ? { email, create_user: false } : { email },
          ),
        },
      ).catch(() => {});
    }
    // The same answer either way, so nobody learns which accounts exist.
    return json({ ok: true });
  }

  return json({ error: "action" }, 400);
});
