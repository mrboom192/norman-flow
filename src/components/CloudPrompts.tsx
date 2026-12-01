import { useEffect, useState } from "react";
import { syncHomePrefsFor, watchHomePrefs } from "../services/cloud/homePrefs";
import {
  copyDeviceVersionsToCloud,
  markCopyAsked,
  startCloud,
} from "../services/cloud/session";
import { useFlow } from "../store/useFlow";
import { AccountPrompts } from "./AccountSheets";
import { ConfirmDialog } from "./ConfirmDialog";

/**
 * Starts optional sign-in, and the first time an account signs in on a
 * device that has saved versions, asks whether to copy them to the account.
 */
export function CloudPrompts() {
  const user = useFlow((s) => s.cloudUser);
  const deviceCount = useFlow((s) => s.savedVersions.length);
  const asked = useFlow((s) =>
    s.cloudUser ? s.cloudCopyAsked[s.cloudUser.id] : true,
  );
  const [copying, setCopying] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    void startCloud();
  }, []);
  // Home's "For you" pins, recently viewed and hide setting follow the
  // account when signed in (src/services/cloud/homePrefs.ts).
  const userId = user?.id ?? null;
  useEffect(watchHomePrefs, []);
  useEffect(() => {
    void syncHomePrefsFor(userId);
  }, [userId]);
  const visible = Boolean(user) && deviceCount > 0 && !asked;
  return (
    <>
      <AccountPrompts />
      <ConfirmDialog
        visible={visible && user?.username != null}
        title="Copy the versions saved on this device to your account?"
        body={
          error
            ? `Couldn’t copy them: ${error} Try again, or choose Not now.`
            : `${deviceCount} saved version${deviceCount === 1 ? "" : "s"} on this device will be added to your account, so they show up wherever you sign in. They stay on this device too.`
        }
        onDismiss={markCopyAsked}
        actions={[
          { label: "Not now", tone: "cancel", onPress: markCopyAsked },
          {
            label: copying ? "Copying…" : "Copy",
            tone: "default",
            onPress: async () => {
              if (copying) return;
              setCopying(true);
              setError("");
              try {
                await copyDeviceVersionsToCloud();
                markCopyAsked();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setCopying(false);
              }
            },
          },
        ]}
      />
    </>
  );
}
