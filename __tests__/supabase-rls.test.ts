/**
 * @jest-environment node
 */
// The database rules for admins, feedback and feedback photos, checked on a
// real Postgres (PGlite) as direct API calls would run them. The checks live
// in __tests__/support/rls-checks.mjs (a separate Node process, because jest
// can't load PGlite); each one becomes a test here.
import { expect, it } from "@jest/globals";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

type Result = { name: string; ok: boolean; error?: string };
const results: Result[] = JSON.parse(
  execFileSync(process.execPath, [join(__dirname, "support/rls-checks.mjs")], {
    encoding: "utf8",
    timeout: 120_000,
  }),
);

it("ran every check", () => {
  expect(results.find((r) => r.name === "setup")).toBeUndefined();
  expect(results.length).toBeGreaterThanOrEqual(13);
});

it.each(results.map((r) => [r.name, r] as const))("%s", (_name, r) => {
  expect(r.error ?? "").toBe("");
  expect(r.ok).toBe(true);
});
