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
        <link rel="manifest" href="/manifest.webmanifest?v=3" />
        {/* The header color behind the status bar (browsers tint their bar
            with it). The app keeps it in sync with the chosen app color. */}
        <meta name="theme-color" content="#263577" />
        {/* ?v=3 makes browsers fetch the new pegasus icons instead of cached ones. */}
        <link rel="icon" href="/favicon.ico?v=3" sizes="any" />
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href="/icons/favicon-32.png?v=3"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="192x192"
          href="/icons/icon-192.png?v=3"
        />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Norman Flow" />
        {/* The installed app draws under the status bar (white icons); a solid
            strip in the header color sits behind the clock (webApp.css). */}
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <ScrollViewStyleReset />
        {/* First paint: the page color behind the app, so the bottom safe
            area matches the page (no navy band). The status bar strip
            (#nf-status) carries the header color. */}
        <style
          dangerouslySetInnerHTML={{
            __html:
              "html,body{background-color:#EEF0FB}#root{background-color:inherit}",
          }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {/* The status bar strip (styled in webApp.css). A real element, not
            a pseudo-element: iOS 26 Safari only takes a solid status bar
            color from a real fixed element at the top; without one it fades
            the scrolling page into the status bar. */}
        <div id="nf-status" aria-hidden="true" />
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
