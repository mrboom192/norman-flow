// "Page not found": any address that isn't a page in the app.
import Head from "expo-router/head";
import { PageMessage } from "../components/PageError";

export const notFoundTitle = "Page not found";
export const notFoundBody =
  "This page doesn’t exist or has moved. Check the address, or go back to Home.";

export default function NotFound() {
  return (
    <>
      <Head>
        <title>Page not found · Norman Flow</title>
        <meta name="robots" content="noindex" />
      </Head>
      <PageMessage kind="missing" title={notFoundTitle} body={notFoundBody} />
    </>
  );
}
