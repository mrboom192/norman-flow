import type { InstallPlatform } from "./installPlatform";

/** Native builds are already installed apps: no install UI. See installPrompt.web.ts. */
export type InstallState = {
  ready: boolean;
  platform?: InstallPlatform;
  available: boolean;
  justInstalled: boolean;
  canPrompt: boolean;
  prompt: () => Promise<"accepted" | "dismissed" | "unavailable">;
};

const native: InstallState = {
  ready: true,
  available: false,
  justInstalled: false,
  canPrompt: false,
  prompt: async () => "unavailable",
};

export function useInstallState(): InstallState {
  return native;
}
export const currentUrl = () => "";
export const chromeIntentUrl = () => "";
export const copyLink = async () => false;
