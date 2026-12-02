import { KeyRound, LogIn, LogOut, UserX, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import {
  ChangePasswordSheet,
  openSavedVersions,
  StatusNote,
  useAccountSheets,
  useStatus,
  useSwitchAccount,
  useUsernameStatus,
} from "../components/AccountSheets";
import {
  useDeleteAccountConfirm,
  useSignOutConfirm,
} from "../components/AccountConfirm";
import { InfoPage, InfoSection } from "../components/InfoPage";
import { OfficialAdminSection } from "../components/OfficialAdmin";
import { TourSpot } from "../components/TourSpot";
import { Button, CriticalButton, Input, T } from "../components/ui";
import { greetingFor, initialsFor } from "../services/cloud/accounts";
import {
  changeEmail,
  changeUsername,
  deleteAccount,
  saveProfileNames,
  sendPasswordReset,
  signOut,
} from "../services/cloud/session";
import { useFlow } from "../store/useFlow";
import { PrivacyNote, privacyFull } from "../components/RecentAccounts";
import { fonts, useTheme } from "../theme";

/**
 * The account page (the header's initials button and Menu → Account):
 * username (changeable, checked as you type), email (changeable, confirmed
 * by email), optional first and last
 * name (only for the greeting and initials, never shown to anyone else),
 * Change or Reset password, Sign out, and Delete account (red, last).
 */
export default function AccountPage() {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  const available = useFlow((s) => s.cloudAvailable);
  const account = useAccountSheets({
    onShowSavedVersions: openSavedVersions,
    onMessage: () => {},
  });
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [first, setFirst] = useState(user?.firstName ?? "");
  const [last, setLast] = useState(user?.lastName ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const status = useUsernameStatus(username, user?.username);
  // Each save shows its result under its own fields: green for success
  // (about 3 seconds), red with the real error.
  const usernameResult = useStatus();
  const nameResult = useStatus();
  const saveUsername = async () => {
    setBusy(true);
    usernameResult.clear();
    try {
      setUsername(await changeUsername(username));
      usernameResult.success("Username saved successfully");
    } catch (e) {
      usernameResult.error(e);
    } finally {
      setBusy(false);
    }
  };
  const saveName = async () => {
    setBusy(true);
    nameResult.clear();
    try {
      // Saved, then read back from Supabase; the store (and Home's
      // greeting) get the confirmed values.
      const saved = await saveProfileNames(first, last);
      setFirst(saved.firstName ?? "");
      setLast(saved.lastName ?? "");
      nameResult.success("Name saved successfully");
    } catch (e) {
      nameResult.error(e);
    } finally {
      setBusy(false);
    }
  };
  const run = async (task: () => Promise<void>, done: string) => {
    setBusy(true);
    setNote("");
    try {
      await task();
      setNote(done);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  // Sign out and Delete account ask first (src/components/AccountConfirm.tsx).
  const signOutConfirm = useSignOutConfirm(
    () => void run(async () => void (await signOut()), "Signed out."),
  );
  const deleteConfirm = useDeleteAccountConfirm(
    () => void run(deleteAccount, "Your account was deleted."),
  );
  // Switch to another account saved on this device, or add one.
  const switcher = useSwitchAccount({ onMessage: setNote });
  if (!user)
    return (
      <InfoPage
        title="Account"
        intro="Sign in to keep saved versions across devices. Everything else works without an account."
      >
        <TourSpot id="account-page">
          <InfoSection title="You’re using Norman Flow as a guest" icon={null}>
            {available ? (
              <Button
                accent
                icon={LogIn}
                label="Sign in or create an account"
                onPress={account.open}
              />
            ) : (
              <T muted size={14}>
                Sign-in isn’t available right now.
              </T>
            )}
          </InfoSection>
        </TourSpot>
        {account.sheets}
      </InfoPage>
    );

  const nameChanged =
    first.trim() !== (user.firstName ?? "") ||
    last.trim() !== (user.lastName ?? "");
  const usernameChanged =
    username.trim().toLowerCase() !== (user.username ?? "");

  return (
    <InfoPage title="Account" intro={greetingFor(user)}>
      <TourSpot id="account-page" style={{ gap: 24 }}>
        <InfoSection title="Your account" icon={null}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.primary,
              }}
            >
              <T
                size={20}
                style={{ color: c.onPrimary, fontFamily: fonts.bold }}
              >
                {initialsFor(user) || "?"}
              </T>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={15} style={{ fontFamily: fonts.bold }}>
                {user.username ?? "No username yet"}
              </T>
              <T muted size={13}>
                {user.email}
              </T>
              {user.role === "admin" && <AdminBadge />}
            </View>
          </View>
        </InfoSection>

        <InfoSection title="Switch account" icon={null}>
          {switcher.section}
        </InfoSection>

        <InfoSection
          title="Name (optional)"
          icon={null}
          note="Only used for your greeting and initials in this app. Never shown to anyone else."
        >
          <Input
            placeholder="First name"
            accessibilityLabel="First name"
            value={first}
            onChangeText={setFirst}
            autoComplete="given-name"
            maxLength={40}
          />
          <Input
            placeholder="Last name"
            accessibilityLabel="Last name"
            value={last}
            onChangeText={setLast}
            autoComplete="family-name"
            maxLength={40}
          />
          <Button
            outline
            label="Save name"
            disabled={busy || !nameChanged}
            onPress={saveName}
          />
          <StatusNote status={nameResult.status} />
        </InfoSection>

        <InfoSection title="Username" icon={null}>
          <Input
            placeholder="Username"
            accessibilityLabel="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
          />
          <T
            size={12}
            muted={status.ok || !status.text}
            accessibilityLiveRegion="polite"
            style={
              !status.ok && status.text ? { color: c.dangerText } : undefined
            }
          >
            {status.text ||
              "3–20 letters, numbers or underscores. Not case-sensitive."}
          </T>
          <Button
            outline
            label="Save username"
            disabled={busy || !usernameChanged || !status.ok}
            onPress={saveUsername}
          />
          <StatusNote status={usernameResult.status} />
        </InfoSection>

        <InfoSection
          title="Email"
          icon={null}
          note="We email a confirmation link. Your email changes once you open it."
        >
          <Input
            placeholder="Email"
            accessibilityLabel="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
          />
          <Button
            outline
            label="Change email"
            disabled={
              busy ||
              !email.trim() ||
              email.trim().toLowerCase() === user.email.toLowerCase()
            }
            onPress={() =>
              run(
                () => changeEmail(email),
                `We sent a confirmation link to ${email.trim()}. Open it to finish changing your email.`,
              )
            }
          />
        </InfoSection>

        <InfoSection title="Password" icon={null}>
          <Button
            outline
            icon={KeyRound}
            label="Change password"
            onPress={() => setChanging(true)}
          />
          <Button
            outline
            label="Reset password by email"
            disabled={busy}
            onPress={() =>
              run(
                () => sendPasswordReset(user.email),
                `We sent a reset link to ${user.email}. Open it to set a new password.`,
              )
            }
          />
        </InfoSection>

        {/* What we can and can't see (reassuring, not a warning). */}
        <PrivacyNote text={privacyFull} card />

        <InfoSection title="Sign out" icon={null}>
          <CriticalButton
            icon={LogOut}
            label="Sign out"
            disabled={busy}
            onPress={signOutConfirm.ask}
          />
        </InfoSection>

        {/* Last, in red: deleting the account (asks twice). */}
        <InfoSection
          title="Delete account"
          icon={null}
          note="Removes your username, name, email and every version saved to your account. This cannot be undone."
        >
          <CriticalButton
            solid
            icon={UserX}
            label="Delete account"
            onPress={deleteConfirm.ask}
          />
        </InfoSection>

        {/* City admins only: Finalize data and Official versions. */}
        <OfficialAdminSection />
        {!!note && (
          <T
            size={13}
            accessibilityLiveRegion="polite"
            style={{ color: c.ink }}
          >
            {note}
          </T>
        )}
      </TourSpot>
      <ChangePasswordSheet
        visible={changing}
        onClose={() => setChanging(false)}
      />
      {switcher.sheet}
      {signOutConfirm.dialog}
      {deleteConfirm.dialog}
    </InfoPage>
  );
}

/** "Admin · City of Norman" on a City admin's account page. */
function AdminBadge() {
  const c = useTheme();
  return (
    <View
      testID="admin-badge"
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: c.primaryTint,
      }}
    >
      <ShieldCheck size={14} color={c.primaryText} />
      <T size={12} style={{ color: c.primaryText, fontFamily: fonts.bold }}>
        Admin · City of Norman
      </T>
    </View>
  );
}
