import {
  ScrollViewStyleReset,
  useServerDocumentContext,
} from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function RootHtml({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } =
    useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <title>Norman Flow</title>
        <meta
          name="description"
          content="See which Norman road segments rank highest for traffic load and collisions, ward by ward."
        />
        {/* Progressive Web App: install metadata and home-screen icons. */}
        <link rel="manifest" href="/manifest.webmanifest?v=2" />
        {/* The navy header color; the app keeps it in sync with the theme. */}
        <meta name="theme-color" content="#263577" />
        {/* ?v=2 makes browsers fetch the new pegasus icons instead of cached ones. */}
        <link rel="icon" href="/favicon.ico?v=2" sizes="any" />
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href="/icons/favicon-32.png?v=2"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="192x192"
          href="/icons/icon-192.png?v=2"
        />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=2" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Norman Flow" />
        {/* The page draws under the iOS status bar (white icons), and the app
            pads its navy header with the safe-area inset. */}
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <ScrollViewStyleReset />
        {/* First paint: the navy header color behind everything, so no light
            strip shows above the header before the app's CSS loads. */}
        <style
          dangerouslySetInnerHTML={{
            __html:
              "html,body{background-color:#263577}#root{background-color:inherit}",
          }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
