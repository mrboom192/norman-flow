// The two round buttons on the right of every main screen's header: Help (?)
// opens the tours, and the account button (the person's initials in the app
// color when signed in, a person icon for guests). Same size, 46×46.
import { router } from "expo-router";
import { CircleHelp, UserRound } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { initialsFor } from "../services/cloud/accounts";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { openSavedVersions, useAccountSheets } from "./AccountSheets";
import { T } from "./ui";

const size = 46;

export function HeaderButtons({
  onHeader = true,
  helpTarget,
  accountTarget,
  buttonsTarget,
}: {
  /** false on the light page (desktop title rows). */
  onHeader?: boolean;
  helpTarget?: object;
  accountTarget?: object;
  /** Both buttons together (the tour's "Help and account buttons"). */
  buttonsTarget?: object;
}) {
  return (
    <View {...buttonsTarget} style={{ flexDirection: "row", gap: 8 }}>
      <View {...helpTarget}>
        <HelpButton onHeader={onHeader} />
      </View>
      <View {...accountTarget}>
        <AccountButton onHeader={onHeader} />
      </View>
    </View>
  );
}

export function HelpButton({ onHeader = true }: { onHeader?: boolean }) {
  const c = useTheme();
  const color = onHeader ? c.onHeader : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Tours and help"
      onPress={() => router.push("/welcome")}
      hitSlop={4}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
        borderColor: onHeader ? c.onHeaderMuted : c.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <CircleHelp size={22} color={color} />
    </Pressable>
  );
}

/**
 * Signed in: initials (first and last name, or the username's first letter)
 * on the app color; opens the account page. Guest: a person icon; opens Sign
 * in / Create account. Hidden when sign-in isn't available.
 */
export function AccountButton({ onHeader = true }: { onHeader?: boolean }) {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  const account = useAccountSheets({
    onShowSavedVersions: openSavedVersions,
    onMessage: () => {},
  });
  if (!account.available) return null;
  const initials = initialsFor(user);
  const fill = onHeader ? c.tabPill : c.primary;
  const onFill = onHeader ? c.onTabPill : c.onPrimary;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={user ? "Account" : "Sign in"}
        onPress={() => (user ? router.push("/account") : account.open())}
        hitSlop={4}
        style={({ pressed }) => ({
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: user ? fill : "transparent",
          borderWidth: 2,
          borderColor: user ? fill : onHeader ? c.onHeaderMuted : c.border,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        {user && initials ? (
          <T
            size={16}
            style={{ color: onFill, fontFamily: fonts.bold }}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {initials}
          </T>
        ) : (
          <UserRound
            size={22}
            color={user ? onFill : onHeader ? c.onHeader : c.ink}
          />
        )}
      </Pressable>
      {!user && account.sheets}
    </>
  );
}
