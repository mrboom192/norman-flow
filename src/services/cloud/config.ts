/**
 * Supabase settings for optional sign-in. Both values are public by design
 * (row-level security protects the data) and come from build-time
 * environment variables (Netlify for the website, .env.local for
 * development). Without them, sign-in is hidden and the app works on this
 * device only.
 */
export const cloudConfig = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  key:
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
    "",
};
export const cloudConfigured = Boolean(cloudConfig.url && cloudConfig.key);
