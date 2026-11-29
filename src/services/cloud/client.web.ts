import type { SupabaseClient } from "@supabase/supabase-js";
import { cloudConfig, cloudConfigured } from "./config";

let client: SupabaseClient | null = null;

/**
 * The Supabase client on the website, created on first use in the browser
 * (never during pre-rendering). The session is kept in localStorage, and the
 * magic link's tokens are read from the page URL when it opens.
 */
export function getSupabase(): SupabaseClient | null {
  if (!cloudConfigured || typeof window === "undefined") return null;
  if (client) return client;
  /* eslint-disable @typescript-eslint/no-require-imports -- loaded only when sign-in is configured */
  const { createClient } =
    require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");
  /* eslint-enable @typescript-eslint/no-require-imports */
  client = createClient(cloudConfig.url, cloudConfig.key, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}

export function authRedirectUrl() {
  return `${window.location.origin}/menu`;
}
