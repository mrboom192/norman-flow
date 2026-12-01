// "Watch line (V/C)" for City admins only: the number box with − / + (steps
// of 0.05), typing from 0.05 to 1.50, Reset to 0.80, and the notes. On the
// Watch list page and in Settings → Admin. It's the admin's own setting
// (profiles.watch_line): it only changes their view, and everyone else sees
// 0.80. Non-admins never see it (it renders nothing), and the database
// refuses the value from them anyway.
import { Minus, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  defaultWatchLine,
  formatWatchLine,
  overCapacityLabel,
  parseWatchLine,
  stepWatchLine,
  watchLineLabel,
  watchLineMax,
  watchLineMin,
} from "../config/watchLine";
import { saveAdminWatchLine } from "../services/cloud/session";
import { useIsAdmin, useWatchLine } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { Input, T } from "./ui";

export const watchLineHelp = `Roads at or above this V/C show on the Watch list. Over capacity stays at ${overCapacityLabel}.`;
export const watchLineAdminNote = `Only changes your view. Everyone else sees ${watchLineLabel}.`;

export function WatchLineControl() {
  const admin = useIsAdmin();
  return admin ? <AdminWatchLine /> : null;
}

function AdminWatchLine() {
  const c = useTheme();
  const line = useWatchLine();
  // What's in the box while typing; null shows the saved value.
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const text = draft ?? formatWatchLine(line);
  // Saves to the admin's profile; the screen updates right away and goes
  // back if saving fails.
  const [saveError, setSaveError] = useState("");
  const saveWatchLine = (value: number) => {
    setSaveError("");
    return saveAdminWatchLine(value).catch((e: unknown) =>
      setSaveError(e instanceof Error ? e.message : String(e)),
    );
  };
  const set = (value: number) => {
    setDraft(null);
    setError("");
    void saveWatchLine(value);
  };
  const onChange = (next: string) => {
    setDraft(next);
    const parsed = parseWatchLine(next);
    if ("value" in parsed) {
      setError("");
      void saveWatchLine(parsed.value);
    } else if (/[^\d.,\s]/.test(next)) setError(parsed.error);
    else setError("");
  };
  // Leaving the box: a bad value says why and the last good value comes back.
  const finish = () => {
    if (draft === null) return;
    const parsed = parseWatchLine(draft);
    if ("value" in parsed) set(parsed.value);
    else {
      setError(parsed.error);
      setDraft(null);
    }
  };
  return (
    <View testID="watch-line-control" style={{ gap: 8 }}>
      <T size={15} style={{ fontFamily: fonts.bold }}>
        Watch line (V/C)
      </T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <StepButton
          icon={Minus}
          label="Lower the watch line by 0.05"
          disabled={line <= watchLineMin}
          onPress={() => set(stepWatchLine(line, -1))}
        />
        <Input
          value={text}
          onChangeText={onChange}
          onBlur={finish}
          onSubmitEditing={finish}
          keyboardType="decimal-pad"
          inputMode="decimal"
          returnKeyType="done"
          accessibilityLabel={`Watch line V/C, ${formatWatchLine(watchLineMin)} to ${formatWatchLine(watchLineMax)}`}
          style={{ flex: 1, maxWidth: 140 }}
        />
        <StepButton
          icon={Plus}
          label="Raise the watch line by 0.05"
          disabled={line >= watchLineMax}
          onPress={() => set(stepWatchLine(line, 1))}
        />
      </View>
      {!!error && (
        <T
          size={13}
          accessibilityLiveRegion="polite"
          style={{ color: c.dangerText }}
        >
          {error} Kept {formatWatchLine(line)}.
        </T>
      )}
      {!!saveError && (
        <T
          size={13}
          accessibilityLiveRegion="polite"
          style={{ color: c.dangerText }}
        >
          {saveError}
        </T>
      )}
      <T muted size={13} style={{ lineHeight: 19 }}>
        {watchLineHelp} {watchLineAdminNote}
      </T>
      <Pressable
        accessibilityRole="button"
        disabled={line === defaultWatchLine && draft === null}
        onPress={() => set(defaultWatchLine)}
        style={({ pressed }) => ({
          minHeight: 44,
          justifyContent: "center",
          alignSelf: "flex-start",
          opacity:
            line === defaultWatchLine && draft === null ? 0.45 : pressed ? 0.6 : 1,
        })}
      >
        <T size={14} style={{ fontFamily: fonts.bold, color: c.primaryText }}>
          Reset to {watchLineLabel}
        </T>
      </Pressable>
    </View>
  );
}

function StepButton({
  icon: Icon,
  label,
  onPress,
  disabled,
}: {
  icon: typeof Plus;
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: c.inputBorder,
        backgroundColor: c.surface,
        opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
      })}
    >
      <Icon size={20} color={c.ink} />
    </Pressable>
  );
}
