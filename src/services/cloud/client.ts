import * as Linking from "expo-linking";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { cloudConfig, cloudConfigured } from "./config";

let client: SupabaseClient | null = null;

/**
 * The Supabase client on iOS and Android, created on first use. As in Expo's
 * Supabase guide, the session is kept with expo-sqlite's localStorage and
 * token refresh only runs while the app is in the foreground.
 */
export function getSupabase(): SupabaseClient | null {
  if (!cloudConfigured) return null;
  if (client) return client;
  // Loaded only once sign-in is configured (and never in tests).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("expo-sqlite/localStorage/install");
  /* eslint-disable @typescript-eslint/no-require-imports -- loaded only when sign-in is configured */
  const { createClient } =
    require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");
  /* eslint-enable @typescript-eslint/no-require-imports */
  client = createClient(cloudConfig.url, cloudConfig.key, {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      // Phones have no page URL; magic links arrive as deep links instead.
      detectSessionInUrl: false,
    },
  });
  const supabase = client;
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
  return client;
}

/** Where the magic link should send people back to. */
export function authRedirectUrl() {
  return Linking.createURL("/menu");
}
