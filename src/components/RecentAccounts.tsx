// Accounts used on this device: "Sign in as…" on the sign-in sheet and the
// Switch account list. Each row: the initial in the account's color, the
// name, @username and the masked email; ⋯ offers Remove from this device.
import { Check, Ellipsis, Lock } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  initialOf,
  type RecentAccount,
} from "../services/cloud/recentAccounts";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { nativeLabel, T } from "./ui";

export function RecentAccountsList({
  title,
  onPick,
  onRemove,
  current,
}: {
  title: string;
  /** Tapped an account (switch, or ask for its password). */
  onPick: (account: RecentAccount) => void;
  onRemove: (account: RecentAccount) => void;
  /** The signed-in account (gets a check). */
  current?: string;
}) {
  const accounts = useFlow((s) => s.recentAccounts);
  const c = useTheme();
  const [menu, setMenu] = useState<string | null>(null);
  if (!accounts.length) return null;
  return (
    <View testID="recent-accounts" style={{ gap: 6 }}>
      <T muted size={13} style={{ fontFamily: fonts.bold }}>
        {title}
      </T>
      <View
        style={{
          borderWidth: 1,
          borderColor: c.divider,
          borderRadius: 16,
          overflow: "hidden",
        }}
      >
        {accounts.map((a, i) => (
          <View
            key={a.id}
            style={{ borderTopWidth: i ? 1 : 0, borderColor: c.divider }}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={nativeLabel(
                  `${a.id === current ? "Current account: " : ""}${a.displayName}${a.username ? `, @${a.username}` : ""}, ${a.maskedEmail}${a.hasSession || a.id === current ? "" : ". Needs your password"}`,
                )}
                onPress={() => onPick(a)}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 60,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: a.color,
                  }}
                >
                  <T size={16} style={{ color: "#FFFFFF", fontFamily: fonts.bold }}>
                    {initialOf(a)}
                  </T>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} numberOfLines={1} style={{ fontFamily: fonts.bold }}>
                    {a.displayName}
                  </T>
                  <T muted size={12} numberOfLines={1}>
                    {a.username ? `@${a.username} · ` : ""}
                    {a.maskedEmail}
                  </T>
                </View>
                {a.id === current ? (
                  <Check size={20} color={c.successText} />
                ) : !a.hasSession ? (
                  <Lock size={16} color={c.muted} />
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More for ${a.displayName}`}
                onPress={() => setMenu(menu === a.id ? null : a.id)}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ellipsis size={18} color={c.ink} />
              </Pressable>
            </View>
            {menu === a.id && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMenu(null);
                  onRemove(a);
                }}
                style={({ pressed }) => ({
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: 16,
                  backgroundColor: c.dataSurface,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <T size={14} style={{ color: c.dangerText, fontFamily: fonts.bold }}>
                  Remove from this device
                </T>
              </Pressable>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

export { privacyFull, privacyShort } from "../config/privacy";

/** A small, muted note with a lock: reassuring, never a warning color. */
export function PrivacyNote({
  text,
  card = false,
}: {
  text: string;
  card?: boolean;
}) {
  const c = useTheme();
  return (
    <View
      testID="privacy-note"
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        ...(card
          ? {
              padding: 14,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: c.divider,
              backgroundColor: c.surface,
            }
          : null),
      }}
    >
      <Lock size={14} color={c.muted} style={{ marginTop: 2 }} />
      <T muted size={12} style={{ flex: 1, lineHeight: 18 }}>
        {text}
      </T>
    </View>
  );
}
