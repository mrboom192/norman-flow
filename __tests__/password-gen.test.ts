// "Suggest a strong password": 16 secure random characters with every kind,
// different each time; the forms keep the password-manager hints; the app
// never stores passwords and has no social sign-in.
import { expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { webcrypto } from "node:crypto";
import {
  generatePassword,
  passwordClasses,
} from "../src/services/cloud/passwordGen";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
if (!globalThis.crypto?.getRandomValues)
  (globalThis as { crypto?: unknown }).crypto = webcrypto;

it("makes 16 characters with lowercase, uppercase, numbers and symbols", () => {
  for (let i = 0; i < 200; i++) {
    const p = generatePassword();
    expect(p).toHaveLength(16);
    for (const set of passwordClasses)
      expect([p, [...p].some((ch) => set.includes(ch))]).toEqual([p, true]);
    expect([...p].every((ch) => passwordClasses.join("").includes(ch))).toBe(
      true,
    );
  }
});

it("is different each time", () => {
  const seen = new Set(Array.from({ length: 500 }, () => generatePassword()));
  expect(seen.size).toBe(500);
});

it("uses the secure random generator, never Math.random", () => {
  const src = read("src/services/cloud/passwordGen.ts");
  expect(src).toMatch(/getRandomValues/);
  expect(src).not.toMatch(/Math\.random/);
  // A broken random source must not produce a password silently.
  expect(() =>
    generatePassword(16, () => {
      throw new Error("no randomness");
    }),
  ).toThrow("no randomness");
});

it("keeps password-manager hints, the reuse note and Supabase-only sign-in", () => {
  const sheets = read("src/components/AccountSheets.tsx");
  expect(sheets).toMatch(
    /autoComplete=\{isNew \? "new-password" : "current-password"\}/,
  );
  expect(sheets).toMatch(
    /textContentType=\{isNew \? "newPassword" : "password"\}/,
  );
  expect(sheets).toMatch(
    /Use a new password you don’t use for any other account\./,
  );
  expect(sheets).toMatch(/Suggest a strong password/);
  expect(sheets).not.toMatch(/autoComplete="username-new"/);
  // Sign up, change and reset all use the shared new-password fields.
  expect(sheets.match(/<NewPasswordFields/g)?.length).toBeGreaterThanOrEqual(3);
  // No social sign-in; passwords are never saved by the app.
  expect(read("src/services/cloud/session.ts")).not.toMatch(/signInWithOAuth/);
  expect(read("src/services/cloud/session.ts")).toMatch(/no Google, Apple/);
  const store = read("src/store/useFlow.ts");
  const saved = store.slice(store.indexOf("partialize:"));
  expect(saved.slice(0, saved.indexOf("}),"))).not.toMatch(/password/i);
});
