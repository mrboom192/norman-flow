// The screen shown when a page crashes (Expo Router's ErrorBoundary, exported
// from the root layout): a plain message, Try again and Go to Home. The rest
// of the app and its data are unaffected. Also used by "Page not found".
import { router, type ErrorBoundaryProps } from "expo-router";
import { Home, RotateCcw, SearchX, TriangleAlert } from "lucide-react-native";
import { ScrollView, View } from "react-native";
import { useTheme } from "../theme";
import { Button, Logo, T } from "./ui";

export function PageMessage({
  kind,
  title,
  body,
  detail,
  onRetry,
}: {
  kind: "error" | "missing";
  title: string;
  body: string;
  detail?: string;
  onRetry?: () => void;
}) {
  const c = useTheme();
  const Icon = kind === "error" ? TriangleAlert : SearchX;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        paddingTop: 64,
      }}
    >
      <View
        testID={kind === "error" ? "page-error" : "page-not-found"}
        style={{ width: "100%", maxWidth: 440, alignItems: "center", gap: 14 }}
      >
        <Logo size={56} />
        <Icon size={28} color={kind === "error" ? c.dangerText : c.muted} />
        <T heading size={24} accessibilityRole="header" style={{ textAlign: "center" }}>
          {title}
        </T>
        <T size={15} style={{ textAlign: "center", lineHeight: 22 }}>
          {body}
        </T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center", paddingTop: 6 }}>
          {onRetry && <Button label="Try again" icon={RotateCcw} onPress={onRetry} />}
          <Button
            label="Go to Home"
            icon={Home}
            outline={!!onRetry}
            onPress={() => router.replace("/")}
          />
        </View>
        {detail ? (
          <T muted size={12} style={{ textAlign: "center" }} selectable>
            {detail}
          </T>
        ) : null}
      </View>
    </ScrollView>
  );
}

export const pageErrorTitle = "Something went wrong on this page";
export const pageErrorBody =
  "The rest of the app and its data are fine. Try again, or go back to Home.";

/** Expo Router's error boundary: any page that crashes shows this. */
export function PageError({ error, retry }: ErrorBoundaryProps) {
  return (
    <PageMessage
      kind="error"
      title={pageErrorTitle}
      body={pageErrorBody}
      detail={error?.message ? `Details: ${error.message.slice(0, 200)}` : undefined}
      onRetry={() => void retry()}
    />
  );
}
