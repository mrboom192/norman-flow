// The watch line is set once (src/config/watchLine.ts). Nothing else may
// write a different watch-line number or compare V/C to 0.9.
import { expect, it } from "@jest/globals";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { faqs } from "../src/config/faq";
import { glossary } from "../src/config/glossary";
import { recommendationDetails } from "../src/config/insightPages";
import {
  watchLineLabel,
  watchLineRecommendation,
} from "../src/config/watchLine";

const root = join(__dirname, "..");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx|js|json)$/.test(name) ? [path] : [];
  });
}

it("has no other watch-line value in the app or the proxy", () => {
  const offenders: string[] = [];
  for (const path of [
    ...files(join(root, "src")),
    ...files(join(root, "proxy/src")),
  ]) {
    if (path.endsWith("watchLine.ts")) continue;
    const text = readFileSync(path, "utf8");
    if (/\bvc\b[^\n]{0,20}>=\s*0?\.9\b|\b0\.90\b/i.test(text))
      offenders.push(path);
    for (const m of text.matchAll(
      /watch\s*(?:line|level)[^.\n]{0,25}?V\/C\s*(\d?\.\d+)/gi,
    ))
      if (m[1] !== watchLineLabel) offenders.push(`${path}: ${m[0]}`);
  }
  expect(offenders).toEqual([]);
});

it("uses the same line in the proxy prompt, FAQ, glossary and recommendations", () => {
  expect(watchLineLabel).toBe("0.80");
  const proxy = readFileSync(join(root, "proxy/src/index.js"), "utf8");
  expect(proxy).toContain(`watch line at V/C ${watchLineLabel}`);
  expect(
    faqs.find((f) => f.question === "What is the watch line?")!.answer,
  ).toContain(`V/C ${watchLineLabel}`);
  expect(glossary.map((g) => g.term)).toContain(
    `Watch line (${watchLineLabel})`,
  );
  expect(recommendationDetails.map((r) => r.title)).toContain(
    watchLineRecommendation,
  );
});
