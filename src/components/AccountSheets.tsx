// Optional sign-in screens (Menu → Saved versions): Sign in (password or a
// one-time link), Create account, Forgot password, Change password, the
// username prompt for older link-only accounts, the new-password screen
// after a reset link, and the "signed in here, not in the app" message.
//
// Sign-in is email or username plus a password (or a one-time email link)
// through Supabase Auth only. There is deliberately no Google, Apple or
// other social sign-in. Passwords are never stored by the app: not in its
// state, device storage or Supabase tables; only Supabase Auth keeps them.
import {
  Bookmark,
  CircleAlert,
  CircleCheck,
  ChevronRight,
  Copy,
  Sparkles,
  CircleUser,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LogIn,
  LogOut,
  UserX,
  X,
  UserPlus,
} from "lucide-react-native";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import {
  accountText,
  identifierKind,
  isEmail,
  normalizeUsername,
  passwordProblem,
  passwordStrength,
  usernameProblem,
} from "../services/cloud/accounts";
import {
  checkUsername,
  claimUsername,
  createAccount,
  deleteAccount,
  sendPasswordReset,
  sendSignInLink,
  changePassword,
  setPassword,
  removeAccount,
  signInWithPassword,
  signOut,
  switchAccount,
} from "../services/cloud/session";
import { generatePassword } from "../services/cloud/passwordGen";
import { useFlow } from "../store/useFlow";
import type { RecentAccount } from "../services/cloud/recentAccounts";
import {
  PrivacyNote,
  privacyShort,
  RecentAccountsList,
} from "./RecentAccounts";
import { fonts, useTheme } from "../theme";
import { useDeleteAccountConfirm, useSignOutConfirm } from "./AccountConfirm";
import { ConfirmDialog } from "./ConfirmDialog";
import { PegasusMark } from "./Pegasus";
import { Sheet } from "./Sheet";
import { scrollToTarget } from "./tourTargets";
import { Button, CriticalButton, Input, T } from "./ui";

export type Status = { tone: "success" | "error"; text: string } | null;

/** How long a success message stays (errors stay until the next try). */
export const successMs = 3000;

/**
 * A field's result message: success in dark green with a check (cleared
 * after about 3 seconds), errors in red with an alert icon until the next
 * try.
 */
export function useStatus() {
  const [status, setStatusState] = useState<Status>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const set = (next: Status) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setStatusState(next);
    if (next?.tone === "success")
      timer.current = setTimeout(() => setStatusState(null), successMs);
  };
  return {
    status,
    success: (text: string) => set({ tone: "success", text }),
    error: (e: unknown) =>
      set({ tone: "error", text: e instanceof Error ? e.message : String(e) }),
    clear: () => set(null),
  };
}

/** The message under a field (see useStatus). */
export function StatusNote({ status }: { status: Status }) {
  const c = useTheme();
  if (!status) return null;
  const success = status.tone === "success";
  const color = success ? c.successText : c.dangerText;
  const Icon = success ? CircleCheck : CircleAlert;
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={success ? undefined : "alert"}
      style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}
    >
      <Icon size={16} color={color} style={{ marginTop: 1 }} />
      <T
        size={13}
        style={{ flex: 1, color, fontFamily: fonts.medium, lineHeight: 19 }}
      >
        {status.text}
      </T>
    </View>
  );
}

/** Opens Menu → Update data and scrolls to its Saved versions group. */
export function openSavedVersions() {
  router.push({ pathname: "/section/[group]", params: { group: "update" } });
  setTimeout(() => scrollToTarget("menu-saved"), 400);
}

/** A password field with a show/hide eye button. */
export function PasswordField({
  value,
  onChangeText,
  label,
  isNew = false,
  onSubmitEditing,
  shown: shownProp,
  onShownChange,
}: {
  value: string;
  onChangeText: (value: string) => void;
  label: string;
  /** True for a password being created (browsers offer to generate one). */
  isNew?: boolean;
  onSubmitEditing?: () => void;
  /** Controlled reveal (the new-password pair shares one). */
  shown?: boolean;
  onShownChange?: (shown: boolean) => void;
}) {
  const c = useTheme();
  const [shownOwn, setShownOwn] = useState(false);
  const shown = shownProp ?? shownOwn;
  const setShown = onShownChange ?? setShownOwn;
  const Icon = shown ? EyeOff : Eye;
  return (
    <Input
      placeholder={label}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete={isNew ? "new-password" : "current-password"}
      textContentType={isNew ? "newPassword" : "password"}
      onSubmitEditing={onSubmitEditing}
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? "Hide password" : "Show password"}
          onPress={() => setShown(!shown)}
          hitSlop={4}
          style={{
            width: 44,
            height: 44,
            marginRight: -10,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon size={20} color={c.muted} />
        </Pressable>
      }
    />
  );
}

/** Shown under every new-password field (sign up, change and reset). */
export const newPasswordNote =
  "Use a new password you don’t use for any other account.";

/**
 * A new password and its confirmation, with the reuse note, the strength
 * hint and "Suggest a strong password" (16 random characters from the secure
 * generator, filled into both fields and shown, with Copy). The fields keep
 * autoComplete "new-password" / textContentType "newPassword", so the
 * browser, iCloud Keychain, Google Password Manager or 1Password can save
 * it. The app never stores a password: it goes only to Supabase Auth.
 */
export function NewPasswordFields({
  password,
  confirm,
  onPassword,
  onConfirm,
  onSubmit,
  label = "Password",
  confirmLabel = "Confirm password",
}: {
  password: string;
  confirm: string;
  onPassword: (value: string) => void;
  onConfirm: (value: string) => void;
  onSubmit?: () => void;
  label?: string;
  confirmLabel?: string;
}) {
  const c = useTheme();
  const [shown, setShown] = useState(false);
  const [suggested, setSuggested] = useState(false);
  const [copyNote, setCopyNote] = useState("");
  const suggest = () => {
    try {
      const next = generatePassword();
      onPassword(next);
      onConfirm(next);
      setShown(true);
      setSuggested(true);
      setCopyNote("");
    } catch (e) {
      setCopyNote(e instanceof Error ? e.message : String(e));
    }
  };
  const copy = async () => {
    try {
      if (Platform.OS === "web" && navigator.clipboard) {
        await navigator.clipboard.writeText(password);
        setCopyNote("Copied.");
      } else {
        await Share.share({ message: password });
      }
    } catch {
      setCopyNote("Couldn’t copy. Show the password and copy it by hand.");
    }
  };
  return (
    <>
      <PasswordField
        label={label}
        isNew
        value={password}
        onChangeText={(value) => {
          onPassword(value);
          setSuggested(false);
        }}
        shown={shown}
        onShownChange={setShown}
      />
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          marginTop: -4,
        }}
      >
        <SmallButton
          icon={Sparkles}
          label="Suggest a strong password"
          onPress={suggest}
        />
        {suggested && <SmallButton icon={Copy} label="Copy" onPress={copy} />}
      </View>
      <T muted size={12}>
        {newPasswordNote}
      </T>
      {(suggested || !!copyNote) && (
        <T size={12} accessibilityLiveRegion="polite" style={{ color: c.ink }}>
          {suggested
            ? "A strong password is filled in both fields. Your browser or password manager can save it when you continue."
            : ""}
          {copyNote ? `${suggested ? " " : ""}${copyNote}` : ""}
        </T>
      )}
      <StrengthHint password={password} />
      <PasswordField
        label={confirmLabel}
        isNew
        value={confirm}
        onChangeText={onConfirm}
        onSubmitEditing={onSubmit}
        shown={shown}
        onShownChange={setShown}
      />
      {!!confirm && confirm !== password && (
        <T size={12} style={{ color: c.dangerText, marginTop: -4 }}>
          Passwords don’t match.
        </T>
      )}
    </>
  );
}

function SmallButton({
  icon: Icon,
  label,
  onPress,
}: {
  icon: typeof Copy;
  label: string;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: c.inputBorder,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon size={16} color={c.ink} />
      <T size={13} style={{ fontFamily: fonts.bold }}>
        {label}
      </T>
    </Pressable>
  );
}

/** Three bars and a word: Too short, Weak, Good or Strong. */
export function StrengthHint({ password }: { password: string }) {
  const c = useTheme();
  const { level, label } = passwordStrength(password);
  if (!password) return null;
  return (
    <View
      accessible
      accessibilityLabel={`Password strength: ${label}`}
      accessibilityLiveRegion="polite"
      style={{ gap: 4, marginTop: -4 }}
    >
      <View style={{ flexDirection: "row", gap: 4 }}>
        {[1, 2, 3].map((n) => (
          <View
            key={n}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: n <= level ? c.primary : c.divider,
            }}
          />
        ))}
      </View>
      <T muted size={12}>
        {label}. At least 8 characters.
      </T>
    </View>
  );
}

/** "Checking…", "Available", "Taken" under the username field. */
/**
 * Checks a username while it's typed: "Available" or "Username taken" (not
 * case-sensitive). `current` (the account's own username) counts as fine.
 */
export function useUsernameStatus(username: string, current?: string | null) {
  const name = normalizeUsername(username);
  const problem = name ? usernameProblem(name) : null;
  const [result, setResult] = useState<{ name: string; status: string }>({
    name: "",
    status: "",
  });
  useEffect(() => {
    if (!name || usernameProblem(name)) return;
    let live = true;
    const timer = setTimeout(() => {
      void checkUsername(name).then((status) => {
        if (live) setResult({ name, status });
      });
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [name]);
  if (!name) return { text: "", ok: false };
  if (problem) return { text: problem, ok: false };
  if (current && name === current) return { text: "Your username", ok: true };
  if (result.name !== name) return { text: "Checking…", ok: false };
  if (result.status === "available") return { text: "Available", ok: true };
  if (result.status === "taken") return { text: "Username taken", ok: false };
  // Couldn't check (offline): let them try; sign-up checks again.
  return { text: "Couldn’t check right now.", ok: true };
}

function Note({ children, tone }: { children: string; tone?: "error" }) {
  const c = useTheme();
  if (!children) return null;
  return (
    <T
      size={13}
      accessibilityLiveRegion="polite"
      style={{
        lineHeight: 19,
        color: tone === "error" ? c.dangerText : c.ink,
        fontFamily: tone === "error" ? fonts.medium : fonts.body,
      }}
    >
      {children}
    </T>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 44,
        justifyContent: "center",
        alignSelf: "flex-start",
      }}
    >
      <T size={14} style={{ color: c.primaryText, fontFamily: fonts.bold }}>
        {label}
      </T>
    </Pressable>
  );
}

function Divider({ label }: { label: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.divider }} />
      <T muted size={12}>
        {label}
      </T>
      <View style={{ flex: 1, height: 1, backgroundColor: c.divider }} />
    </View>
  );
}

type Mode = "signin" | "create" | "forgot";

/** Sign in, Create account and Forgot password, in one sheet. */
export function AccountSheet({
  visible,
  onClose,
  onDone,
  prefill,
  addAnother = false,
}: {
  visible: boolean;
  onClose: () => void;
  /** Called with a message after signing in or creating an account. */
  onDone: (message: string) => void;
  /** A saved account's username: asks only for its password. */
  prefill?: string;
  /** "Add another account": signs in without signing out the current one. */
  addAnother?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("signin");
  const [identifier, setIdentifier] = useState(prefill ?? "");
  const current = useFlow((s) => s.cloudUser?.id);
  const [password, setPasswordValue] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; tone?: "error" }>({
    text: "",
  });
  const usernameStatus = useUsernameStatus(username);
  const go = (next: Mode) => {
    setMode(next);
    setNote({ text: "" });
    setPasswordValue("");
    setConfirm("");
  };
  const run = async (label: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(label);
    setNote({ text: "" });
    try {
      await task();
    } catch (e) {
      setNote({
        text: e instanceof Error ? e.message : String(e),
        tone: "error",
      });
    } finally {
      setBusy("");
    }
  };
  const close = () => {
    go("signin");
    onClose();
  };

  // "Sign in as…": a saved account with a session switches straight in;
  // otherwise its username is filled in and only the password is asked.
  const pickAccount = (a: RecentAccount) =>
    run("switch", async () => {
      if (a.id === current) return close();
      const result = a.hasSession ? await switchAccount(a.id) : "password";
      if (result === "switched") {
        close();
        onDone(`Switched to ${a.displayName}.`);
        return;
      }
      setIdentifier(a.username ?? "");
      setPasswordValue("");
      setNote({
        text: `Enter the password for ${a.displayName}${a.username ? "" : " (with your email)"}.`,
      });
    });
  const forgetAccount = (a: RecentAccount) =>
    run("remove", async () => {
      await removeAccount(a.id);
      setNote({ text: `${a.displayName} was removed from this device.` });
    });

  const signIn = () =>
    run("password", async () => {
      await signInWithPassword(identifier, password);
      setPasswordValue("");
      close();
      onDone("Signed in. Saved versions sync to your account.");
    });
  const emailLink = () =>
    run("link", async () => {
      if (identifierKind(identifier) === "invalid")
        throw new Error("Enter your username or email.");
      await sendSignInLink(identifier);
      setNote({ text: accountText.linkSent });
    });
  const reset = () =>
    run("reset", async () => {
      if (identifierKind(identifier) === "invalid")
        throw new Error("Enter your username or email.");
      await sendPasswordReset(identifier);
      setNote({ text: accountText.resetSent });
    });
  const create = () =>
    run("create", async () => {
      if (password !== confirm) throw new Error("Passwords don’t match.");
      const { signedIn } = await createAccount({ username, email, password });
      if (signedIn) {
        close();
        onDone(`Account created. Signed in as ${normalizeUsername(username)}.`);
      } else {
        setIdentifier(normalizeUsername(username));
        go("signin");
        setNote({
          text: `Almost done: we emailed a confirmation link to ${email.trim()}. Open it, then sign in with your username or email and password.`,
        });
      }
    });

  const createProblem =
    usernameProblem(username) ??
    (usernameStatus.ok ? null : "username") ??
    (isEmail(email) ? null : "email") ??
    passwordProblem(password) ??
    (password === confirm ? null : "confirm");

  return (
    <Sheet
      title={
        mode === "create"
          ? "Create account"
          : mode === "forgot"
            ? "Forgot password"
            : addAnother
              ? "Add another account"
              : "Sign in"
      }
      visible={visible}
      onClose={close}
    >
      {mode === "signin" && (
        <>
          <RecentAccountsList
            title="Sign in as…"
            current={current}
            onPick={pickAccount}
            onRemove={forgetAccount}
          />
          <T muted size={13}>
            {addAnother
              ? "Your current account stays saved on this device; switch back any time."
              : "Sign in to keep your saved versions in sync on every device. The app works fully without signing in."}
          </T>
          <Input
            placeholder="Username or email"
            accessibilityLabel="Username or email"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
          />
          <T heading size={16}>
            Sign in with password
          </T>
          <PasswordField
            label="Password"
            value={password}
            onChangeText={setPasswordValue}
            onSubmitEditing={signIn}
          />
          <Button
            label={busy === "password" ? "Signing in…" : "Sign in"}
            disabled={!!busy || !identifier.trim() || !password}
            onPress={signIn}
          />
          <TextLink label="Forgot password?" onPress={() => go("forgot")} />
          <Divider label="or" />
          <Button
            outline
            label={
              busy === "link" ? "Sending…" : "Email me a one-time sign-in link"
            }
            disabled={!!busy || !identifier.trim()}
            onPress={emailLink}
          />
          <T muted size={12}>
            {accountText.linkNote}
          </T>
          <Note tone={note.tone}>{note.text}</Note>
          <Divider label="New here?" />
          <Button outline label="Create account" onPress={() => go("create")} />
          <PrivacyNote text={privacyShort} />
        </>
      )}

      {mode === "create" && (
        <>
          <Input
            placeholder="Username"
            accessibilityLabel="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            maxLength={20}
          />
          <T
            muted={!usernameStatus.text || usernameStatus.ok}
            size={12}
            accessibilityLiveRegion="polite"
            style={{ marginTop: -4 }}
          >
            {usernameStatus.text ||
              "3–20 letters, numbers or underscores. Not case-sensitive."}
          </T>
          <Input
            placeholder="Email"
            accessibilityLabel="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
          />
          <NewPasswordFields
            password={password}
            confirm={confirm}
            onPassword={setPasswordValue}
            onConfirm={setConfirm}
            onSubmit={create}
          />
          <PrivacyNote text={privacyShort} />
          <Button
            label={busy === "create" ? "Creating…" : "Create account"}
            disabled={!!busy || createProblem !== null}
            onPress={create}
          />
          <T muted size={12}>
            We store your username and email to sign you in, and your saved
            versions. Nothing else.
          </T>
          <Note tone={note.tone}>{note.text}</Note>
          <TextLink
            label="Already have an account? Sign in"
            onPress={() => go("signin")}
          />
        </>
      )}

      {mode === "forgot" && (
        <>
          <T muted size={13}>
            Enter your username or email. We’ll email the address on the account
            a link to set a new password.
          </T>
          <Input
            placeholder="Username or email"
            accessibilityLabel="Username or email"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            onSubmitEditing={reset}
          />
          <Button
            label={busy === "reset" ? "Sending…" : "Email me a reset link"}
            disabled={!!busy || !identifier.trim()}
            onPress={reset}
          />
          <Note tone={note.tone}>{note.text}</Note>
          <TextLink label="Back to sign in" onPress={() => go("signin")} />
        </>
      )}
    </Sheet>
  );
}

/** The signed-in username (or email), for password managers only. */
function HiddenUsername() {
  const user = useFlow((s) => s.cloudUser);
  const value = user?.username ?? user?.email ?? "";
  if (!value) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        width: 1,
        height: 1,
        overflow: "hidden",
        opacity: 0,
      }}
    >
      <Input
        value={value}
        editable={false}
        autoComplete="username"
        textContentType="username"
        accessibilityLabel="Username"
        {...({ tabIndex: -1, "aria-hidden": true } as object)}
      />
    </View>
  );
}

/** New password + confirm; used for Change password and after a reset link. */
function NewPasswordForm({
  intro,
  buttonLabel,
  onSaved,
  withUsername = false,
}: {
  intro: string;
  buttonLabel: string;
  onSaved: () => void;
  /** Also pick a username (accounts that don't have one yet), in this same form. */
  withUsername?: boolean;
}) {
  const [password, setPasswordValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [username, setUsername] = useState("");
  const status = useUsernameStatus(withUsername ? username : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    if (busy) return;
    if (password !== confirm) return setError("Passwords don’t match.");
    if (withUsername && !status.ok) return;
    setBusy(true);
    setError("");
    try {
      await setPassword(password);
      if (withUsername) await claimUsername(username);
      setPasswordValue("");
      setConfirm("");
      setUsername("");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <T muted size={13}>
        {intro}
      </T>
      {withUsername && (
        <>
          <Input
            placeholder="Username"
            accessibilityLabel="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            maxLength={20}
          />
          <T
            muted={!status.text || status.ok}
            size={12}
            accessibilityLiveRegion="polite"
            style={{ marginTop: -4 }}
          >
            {status.text ||
              "3–20 letters, numbers or underscores. Not case-sensitive."}
          </T>
        </>
      )}
      {/* Password managers save a new password with the account's username;
          this form has no visible username field, so a hidden, read-only one
          carries it. */}
      {!withUsername && <HiddenUsername />}
      <NewPasswordFields
        label="New password"
        confirmLabel="Confirm new password"
        password={password}
        confirm={confirm}
        onPassword={setPasswordValue}
        onConfirm={setConfirm}
        onSubmit={save}
      />
      <Button
        label={busy ? "Saving…" : buttonLabel}
        disabled={
          busy ||
          !!passwordProblem(password) ||
          password !== confirm ||
          (withUsername && !status.ok)
        }
        onPress={save}
      />
      <Note tone="error">{error}</Note>
    </>
  );
}

/**
 * Change password: Current password, New password, Confirm new password.
 * The current password is checked first (signing in again with it); a wrong
 * one changes nothing. Suggest a strong password fills New and Confirm only.
 * On success the fields clear, the person stays signed in and "Password
 * changed successfully" shows in green.
 */
export function ChangePasswordSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet title="Change password" visible={visible} onClose={onClose}>
      <ChangePasswordForm />
    </Sheet>
  );
}

export function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [password, setPasswordValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const result = useStatus();
  const save = async () => {
    if (busy) return;
    if (password !== confirm)
      return result.error(new Error("Passwords don’t match."));
    setBusy(true);
    result.clear();
    try {
      await changePassword(current, password);
      setCurrent("");
      setPasswordValue("");
      setConfirm("");
      result.success("Password changed successfully");
    } catch (e) {
      result.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <T muted size={13}>
        Enter your current password, then choose a new one (at least 8
        characters). You stay signed in here.
      </T>
      {/* Password managers save the new password with the account's
          username; a hidden, read-only field carries it. */}
      <HiddenUsername />
      <PasswordField
        label="Current password"
        value={current}
        onChangeText={setCurrent}
      />
      <NewPasswordFields
        label="New password"
        confirmLabel="Confirm new password"
        password={password}
        confirm={confirm}
        onPassword={setPasswordValue}
        onConfirm={setConfirm}
        onSubmit={save}
      />
      <Button
        label={busy ? "Saving…" : "Change password"}
        disabled={
          busy ||
          !current ||
          !!passwordProblem(password) ||
          password !== confirm
        }
        onPress={save}
      />
      <StatusNote status={result.status} />
    </>
  );
}

/**
 * Account prompts shown over the app: set a new password after a reset link,
 * pick a username (older link-only accounts), and the message for a sign-in
 * link opened in a phone's browser instead of the installed app.
 */
export function AccountPrompts() {
  const notice = useFlow((s) => s.cloudNotice);
  const user = useFlow((s) => s.cloudUser);
  const [message, setMessage] = useState("");
  // After a reset link the one popup is "Set a new password" (with the
  // username field when the account has none); the username popup never
  // follows it in the same visit.
  const [resetDone, setResetDone] = useState(false);
  const clear = () => useFlow.setState({ cloudNotice: null });
  const recovering = notice === "recovery" && Boolean(user);
  return (
    <>
      <Sheet title="Set a new password" visible={recovering} onClose={clear}>
        <NewPasswordForm
          intro={
            user?.username === null
              ? "Choose a username and a new password (at least 8 characters). After this, sign in with either on any device, including the installed app."
              : "Choose a new password (at least 8 characters). After this, sign in with it on any device, including the installed app."
          }
          withUsername={user?.username === null}
          buttonLabel="Save new password"
          onSaved={() => {
            setResetDone(true);
            clear();
            setMessage(
              "Password changed. You’re signed in here. Sign in with your new password on your other devices.",
            );
          }}
        />
      </Sheet>
      <UsernamePrompt
        visible={
          !recovering &&
          !resetDone &&
          !message &&
          Boolean(user) &&
          user?.username === null
        }
      />
      <ConfirmDialog
        visible={notice === "browser" || Boolean(message)}
        title={message ? "Password changed" : "Signed in"}
        body={message || accountText.browserSignedIn}
        onDismiss={() => {
          setMessage("");
          if (notice === "browser") clear();
        }}
        actions={[
          {
            label: "OK",
            tone: "default",
            onPress: () => {
              setMessage("");
              if (notice === "browser") clear();
            },
          },
        ]}
      />
    </>
  );
}

/** Accounts that have no username pick one and set a password (required). */
function UsernamePrompt({ visible }: { visible: boolean }) {
  const c = useTheme();
  const [username, setUsername] = useState("");
  const [password, setPasswordValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const status = useUsernameStatus(username);
  const save = async () => {
    if (busy) return;
    if (password !== confirm) return setError("Passwords don’t match.");
    setBusy(true);
    setError("");
    try {
      await setPassword(password);
      await claimUsername(username);
      setUsername("");
      setPasswordValue("");
      setConfirm("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title="Pick a username"
      visible={visible}
      onClose={() => void signOut()}
    >
      <T muted size={13}>
        Accounts now have a username and a password. Choose both to continue (at
        least 8 characters). Closing this signs you out.
      </T>
      <Input
        placeholder="Username"
        accessibilityLabel="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        maxLength={20}
      />
      <T
        muted={!status.text || status.ok}
        size={12}
        accessibilityLiveRegion="polite"
        style={{ marginTop: -4 }}
      >
        {status.text ||
          "3–20 letters, numbers or underscores. Not case-sensitive."}
      </T>
      <NewPasswordFields
        password={password}
        confirm={confirm}
        onPassword={setPasswordValue}
        onConfirm={setConfirm}
        onSubmit={save}
      />
      <Button
        label={busy ? "Saving…" : "Save username and password"}
        disabled={
          busy ||
          !status.ok ||
          !!passwordProblem(password) ||
          password !== confirm
        }
        onPress={save}
      />
      {!!error && (
        <T
          size={13}
          style={{ color: c.dangerText }}
          accessibilityLiveRegion="polite"
        >
          {error}
        </T>
      )}
    </Sheet>
  );
}

/** Green "signed in" dot on the Menu header's account button. */
export const signedInDot = "#1E9E4A";

/**
 * The account button at the top right of the Menu header: the Pegasus app
 * icon in a round 44×44 button. Signed out it opens Sign in; signed in it
 * shows a green dot and opens the account sheet. Hidden when sign-in isn't
 * available (no Supabase settings, or the service is down).
 */
/**
 * The sign-in or account sheet, for any control that opens it (the Menu's
 * account button, the header logo). `sheets` must be rendered once.
 */
export function useAccountSheets({
  onShowSavedVersions,
  onMessage,
}: {
  onShowSavedVersions: () => void;
  onMessage: (message: string) => void;
}) {
  const available = useFlow((s) => s.cloudAvailable);
  const user = useFlow((s) => s.cloudUser);
  const [open, setOpen] = useState(false);
  const name = user?.username ?? user?.email ?? "";
  const sheets = !available ? null : user ? (
    <SignedInSheet
      visible={open}
      onClose={() => setOpen(false)}
      onShowSavedVersions={() => {
        setOpen(false);
        onShowSavedVersions();
      }}
      onMessage={onMessage}
    />
  ) : (
    <AccountSheet
      visible={open}
      onClose={() => setOpen(false)}
      onDone={onMessage}
    />
  );
  return {
    available,
    signedIn: Boolean(user),
    label: user ? `Account, signed in as ${name}` : "Sign in",
    open: () => setOpen(true),
    sheets,
  };
}

export function AccountMenuButton(props: {
  onShowSavedVersions: () => void;
  onMessage: (message: string) => void;
}) {
  const c = useTheme();
  const account = useAccountSheets(props);
  if (!account.available) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={account.label}
        onPress={account.open}
        hitSlop={4}
        style={({ pressed }) => ({
          width: 46,
          height: 46,
          borderRadius: 23,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.surface,
          borderWidth: 2,
          borderColor: c.headerStrip,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <PegasusMark size={32} />
        {account.signedIn && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              right: -1,
              bottom: -1,
              width: 14,
              height: 14,
              borderRadius: 7,
              backgroundColor: signedInDot,
              borderWidth: 2,
              borderColor: c.header,
            }}
          />
        )}
      </Pressable>
      {account.sheets}
    </>
  );
}

/**
 * The Pegasus logo and "Norman Flow" name in a header, as one button that
 * opens Sign in (signed out) or the account sheet (signed in). Without
 * sign-in it falls back to `fallback` (going Home on the desktop header).
 */
export function LogoAccountButton({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback?: () => void;
}) {
  const [message, setMessage] = useState("");
  const account = useAccountSheets({
    onShowSavedVersions: openSavedVersions,
    onMessage: setMessage,
  });
  if (!account.available && !fallback) return <>{children}</>;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          account.available
            ? `Norman Flow. ${account.label}`
            : "Norman Flow home"
        }
        onPress={account.available ? account.open : fallback}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: 44,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        {children}
      </Pressable>
      {account.sheets}
      <ConfirmDialog
        visible={Boolean(message)}
        title={message}
        body=""
        onDismiss={() => setMessage("")}
        actions={[
          { label: "OK", tone: "default", onPress: () => setMessage("") },
        ]}
      />
    </>
  );
}

/**
 * "Switch account": the accounts saved on this device (a check on the
 * current one) and "Add another account". Picking one switches straight in
 * when its session is still saved; otherwise it asks only for its password.
 * Adding another signs in without signing out the current account. Render
 * `section` where the list goes and `sheet` once, outside any other sheet.
 */
export function useSwitchAccount({
  onMessage,
  onLeave,
}: {
  onMessage: (message: string) => void;
  /** Called before the sign-in sheet opens (close the sheet you're in). */
  onLeave?: () => void;
}) {
  const current = useFlow((s) => s.cloudUser?.id);
  const [signIn, setSignIn] = useState<{ prefill?: string } | null>(null);
  const [error, setError] = useState("");
  const pick = async (a: RecentAccount) => {
    setError("");
    if (a.id === current) return;
    try {
      const result = a.hasSession ? await switchAccount(a.id) : "password";
      if (result === "switched") onMessage(`Switched to ${a.displayName}.`);
      else {
        onLeave?.();
        setSignIn({ prefill: a.username ?? undefined });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const remove = async (a: RecentAccount) => {
    setError("");
    try {
      await removeAccount(a.id);
      onMessage(`${a.displayName} was removed from this device.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const section = (
    <View testID="switch-account" style={{ gap: 10 }}>
      <RecentAccountsList
        title="Switch account"
        current={current}
        onPick={(a) => void pick(a)}
        onRemove={(a) => void remove(a)}
      />
      <Button
        outline
        icon={UserPlus}
        label="Add another account"
        onPress={() => {
          onLeave?.();
          setSignIn({});
        }}
      />
      {!!error && <Note tone="error">{error}</Note>}
    </View>
  );
  const sheet = (
    <AccountSheet
      key={signIn?.prefill ?? "add"}
      visible={signIn !== null}
      addAnother
      prefill={signIn?.prefill}
      onClose={() => setSignIn(null)}
      onDone={(message) => {
        setSignIn(null);
        onMessage(message);
      }}
    />
  );
  return { section, sheet };
}

/** Signed in: who, Saved versions, Change password, Sign out, Delete my account. */
function SignedInSheet({
  visible,
  onClose,
  onShowSavedVersions,
  onMessage,
}: {
  visible: boolean;
  onClose: () => void;
  onShowSavedVersions: () => void;
  onMessage: (message: string) => void;
}) {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const name = user?.username ?? user?.email ?? "";
  const run = async (task: () => Promise<void>, done: string) => {
    setError("");
    try {
      await task();
      onClose();
      onMessage(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  // Sign out and Delete account ask first (src/components/AccountConfirm.tsx).
  const signOutConfirm = useSignOutConfirm(
    () => void run(signOut, "Signed out."),
  );
  const deleteConfirm = useDeleteAccountConfirm(
    () =>
      void run(
        deleteAccount,
        "Your account and its saved versions were deleted.",
      ),
  );
  const switcher = useSwitchAccount({
    onMessage: (message) => {
      onClose();
      onMessage(message);
    },
    onLeave: onClose,
  });
  return (
    <>
      {switcher.sheet}
      <Sheet title="Account" visible={visible} onClose={onClose}>
        {/* Opens the full account page (username, email, password, name). */}
        <Pressable
          accessibilityRole="link"
          accessibilityHint="Opens your account page"
          onPress={() => {
            onClose();
            router.push("/account");
          }}
          style={({ pressed }) => ({
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <PegasusMark size={40} />
          <View style={{ flex: 1 }}>
            <T size={15} style={{ fontFamily: fonts.bold }}>
              Signed in as {name}
            </T>
            {!!user?.username && (
              <T muted size={12}>
                {user.email}
              </T>
            )}
          </View>
          <ChevronRight size={20} color={c.muted} />
        </Pressable>
        {switcher.section}
        <Button
          outline
          icon={Bookmark}
          label="Saved versions"
          onPress={onShowSavedVersions}
        />
        <Button
          outline
          icon={KeyRound}
          label="Change password"
          onPress={() => setChanging(true)}
        />
        <CriticalButton
          icon={LogOut}
          label="Sign out"
          onPress={signOutConfirm.ask}
        />
        <CriticalButton
          solid
          icon={UserX}
          label="Delete account"
          onPress={deleteConfirm.ask}
        />
        {!!error && (
          <T size={13} style={{ color: c.dangerText }}>
            {error}
          </T>
        )}
      </Sheet>
      <ChangePasswordSheet
        visible={changing}
        onClose={() => setChanging(false)}
      />
      {signOutConfirm.dialog}
      {deleteConfirm.dialog}
    </>
  );
}

/** The guest notice (Menu and Saved versions), word for word. */
export const guestNoticeText =
  "You’re using Norman Flow as a guest. Your saved versions stay only on this device and aren’t backed up. Sign in to keep them across devices.";

/**
 * A small banner while signed out (and sign-in is available), with Sign in
 * and a close button. Closing it hides it everywhere for this visit; it
 * comes back on the next visit. It never blocks anything.
 */
export function GuestNotice() {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  const dismissed = useFlow((s) => s.guestNoticeDismissed);
  const [message, setMessage] = useState("");
  const account = useAccountSheets({
    onShowSavedVersions: () => undefined,
    onMessage: setMessage,
  });
  if (!account.available || user) return account.sheets;
  return (
    <>
      {!dismissed && (
        <View
          accessibilityRole="summary"
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 10,
            padding: 14,
            paddingRight: 6,
            borderRadius: 18,
            backgroundColor: c.tileTint,
          }}
        >
          <Info size={18} color={c.onTileTint} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, gap: 10 }}>
            <T size={13} style={{ lineHeight: 19, color: c.ink }}>
              {guestNoticeText}
            </T>
            <Button
              accent
              icon={LogIn}
              label="Sign in"
              onPress={account.open}
              style={{ alignSelf: "flex-start", minHeight: 44 }}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close guest notice"
            onPress={() => useFlow.setState({ guestNoticeDismissed: true })}
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={18} color={c.muted} />
          </Pressable>
        </View>
      )}
      {account.sheets}
      <ConfirmDialog
        visible={Boolean(message)}
        title={message}
        body=""
        onDismiss={() => setMessage("")}
        actions={[
          { label: "OK", tone: "default", onPress: () => setMessage("") },
        ]}
      />
    </>
  );
}

/**
 * Menu → Account: signed out, "Using Norman Flow as a guest" with Sign in;
 * signed in, who is signed in with Sign out. Signing out keeps the
 * account's saved versions in the account and deletes nothing on the device.
 */
export function AccountPanel() {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  const [busy, setBusy] = useState(false);
  const [note, onMessage] = useState("");
  const account = useAccountSheets({
    onShowSavedVersions: openSavedVersions,
    onMessage,
  });
  // Sign out asks first (src/components/AccountConfirm.tsx).
  const signOutConfirm = useSignOutConfirm(async () => {
    setBusy(true);
    try {
      await signOut();
      onMessage("Signed out.");
    } catch (e) {
      onMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  });
  if (!account.available) return null;
  return (
    <View
      style={{
        paddingVertical: 12,
        gap: 10,
        borderTopWidth: 1,
        borderColor: c.divider,
      }}
    >
      {/* Signed in: the row opens the full account page. */}
      <Pressable
        disabled={!user}
        accessibilityRole={user ? "link" : undefined}
        accessibilityHint={user ? "Opens your account page" : undefined}
        onPress={() => router.push("/account")}
        style={({ pressed }) => ({
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <CircleUser size={20} strokeWidth={2} color={c.ink} />
        <View style={{ flex: 1 }}>
          <T size={14} style={{ fontFamily: fonts.bold }}>
            {user
              ? `Signed in as ${user.username ?? user.email}`
              : "Using Norman Flow as a guest"}
          </T>
          <T muted size={12}>
            {user
              ? "Saved versions sync to your account."
              : "Everything works without an account."}
          </T>
        </View>
        {user && <ChevronRight size={20} color={c.muted} />}
      </Pressable>
      {user ? (
        <CriticalButton
          icon={LogOut}
          label="Sign out"
          disabled={busy}
          onPress={signOutConfirm.ask}
        />
      ) : (
        <Button
          accent
          icon={LogIn}
          label="Sign in"
          onPress={account.open}
          style={{ alignSelf: "flex-start" }}
        />
      )}
      {!!note && (
        <T size={13} accessibilityLiveRegion="polite" style={{ color: c.ink }}>
          {note}
        </T>
      )}
      {account.sheets}
      {signOutConfirm.dialog}
    </View>
  );
}
