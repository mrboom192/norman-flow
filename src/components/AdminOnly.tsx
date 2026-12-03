// Admin-only pages (the inbox): everyone else sees only a short note, and no
// feedback is ever loaded for them. The database refuses it anyway.
import { router } from "expo-router";
import type { ReactNode } from "react";
import { InfoPage, Paragraph } from "./InfoPage";
import { Button } from "./ui";
import { useFlow } from "../store/useFlow";

export function AdminOnly({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const user = useFlow((s) => s.cloudUser);
  if (user?.role === "admin") return <>{children}</>;
  // Signed in, profile still loading: wait rather than say no.
  const checking = !!user && user.role === undefined;
  return (
    <InfoPage title={title}>
      <Paragraph>
        {checking
          ? "Checking your account…"
          : "Admins only. This page is for City of Norman admins."}
      </Paragraph>
      {!checking && (
        <Button
          outline
          label="Go to Menu"
          onPress={() => router.replace("/menu")}
        />
      )}
    </InfoPage>
  );
}
