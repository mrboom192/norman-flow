// The website's password reset page. Every "Forgot password" or "Reset
// password by email" link opens here (never an app link), so it works on any
// device. It reads the recovery link, asks for the new password (the same
// rules and show/hide as sign-up), saves it, and signs the account out
// everywhere so it signs in again with the new password. An expired or used
// link says so, with "Send a new link".
import { router } from "expo-router";
import { CircleCheck, LogIn } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  AccountSheet,
  NewPasswordFields,
} from "../components/AccountSheets";
import { InfoPage, Paragraph } from "../components/InfoPage";
import { Button, FullSection, Input, T } from "../components/ui";
import { passwordProblem } from "../services/cloud/accounts";
import { getSupabase } from "../services/cloud/client";
import {
  finishPasswordReset,
  sendPasswordReset,
} from "../services/cloud/session";
import { linkError, resetText } from "../services/cloud/resetLink";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";

type Stage = "checking" | "form" | "expired" | "done";

export default function ResetPassword() {
  const c = useTheme();
  const cloudAvailable = useFlow((s) => s.cloudAvailable);
  // An error in the address (expired or used link) shows right away.
  const [stage, setStage] = useState<Stage>(() =>
    typeof window !== "undefined" &&
    window.location?.href &&
    linkError(window.location.href)
      ? "expired"
      : "checking",
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [note, setNote] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  // Reads the link: an error in the address, or a recovery session from it.
  useEffect(() => {
    const client = getSupabase();
    if (!client || stage === "expired") return;
    let live = true;
    const ready = () => live && setStage((s) => (s === "checking" ? "form" : s));
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && event === "SIGNED_IN"))
        ready();
    });
    void client.auth.getSession().then(({ data: d }) => {
      if (d.session) ready();
    });
    // No session from the link after a few seconds: it was used or expired.
    const timer = setTimeout(
      () => live && setStage((s) => (s === "checking" ? "expired" : s)),
      6000,
    );
    return () => {
      live = false;
      clearTimeout(timer);
      data.subscription.unsubscribe();
    };
    // Once per page (and again once sign-in becomes available).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudAvailable]);

  const save = async () => {
    setError("");
    if (password !== confirm) return setError("Passwords don’t match.");
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await finishPasswordReset(password);
      setPassword("");
      setConfirm("");
      setStage("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    setError("");
    setNote("");
    setBusy(true);
    try {
      await sendPasswordReset(identifier);
      setNote(resetText.newSent);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <InfoPage title="Reset your password">
      {stage === "checking" && <Paragraph>Checking your link…</Paragraph>}

      {stage === "form" && (
        <FullSection style={{ gap: 12 }}>
          <T heading size={18} accessibilityRole="header">
            Choose a new password
          </T>
          <NewPasswordFields
            password={password}
            confirm={confirm}
            onPassword={setPassword}
            onConfirm={setConfirm}
            onSubmit={save}
            label="New password"
            confirmLabel="Confirm new password"
          />
          {!!error && (
            <T size={14} style={{ color: c.dangerText }}>
              {error}
            </T>
          )}
          <Button
            label={busy ? "Saving…" : "Save new password"}
            disabled={busy || !password || !confirm}
            onPress={save}
          />
        </FullSection>
      )}

      {stage === "done" && (
        <FullSection style={{ gap: 14, alignItems: "flex-start" }}>
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <CircleCheck size={22} color={c.successText} />
            <T
              size={15}
              accessibilityLiveRegion="polite"
              style={{ flex: 1, fontFamily: fonts.bold, lineHeight: 21 }}
            >
              {resetText.done}
            </T>
          </View>
          <Button
            accent
            icon={LogIn}
            label="Sign in"
            onPress={() => setSigningIn(true)}
          />
        </FullSection>
      )}

      {stage === "expired" && (
        <FullSection style={{ gap: 12 }}>
          <T size={15} accessibilityRole="alert" style={{ lineHeight: 21 }}>
            {resetText.expired}
          </T>
          <Input
            placeholder="Username or email"
            accessibilityLabel="Username or email"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            onSubmitEditing={resend}
          />
          <Button
            label={busy ? "Sending…" : "Send a new link"}
            disabled={busy || !identifier.trim()}
            onPress={resend}
          />
          {!!note && (
            <T muted size={14} accessibilityLiveRegion="polite">
              {note}
            </T>
          )}
          {!!error && (
            <T size={14} style={{ color: c.dangerText }}>
              {error}
            </T>
          )}
        </FullSection>
      )}

      <AccountSheet
        visible={signingIn}
        onClose={() => setSigningIn(false)}
        onDone={() => {
          setSigningIn(false);
          router.replace("/");
        }}
      />
    </InfoPage>
  );
}
