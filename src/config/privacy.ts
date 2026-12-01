// What the app can and can't see about an account, word for word. Shown on
// the Account page, under sign-in and create-account (short version), in the
// FAQ and the chatbot's answers. No imports, so any module can use it.

/** The full note (Account page, FAQ, chatbot). */
export const privacyFull =
  "Your password is private. We can’t see your password. It’s scrambled before it’s saved, so no one, including our team, can read it. We can see your username, email, name, and when you signed up and last signed in.";

/** The short line under the sign-in and create-account forms. */
export const privacyShort =
  "We can’t see your password. We can see your username and email.";
