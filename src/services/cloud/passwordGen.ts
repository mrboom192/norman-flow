// "Suggest a strong password": 16 random characters with lowercase and
// uppercase letters, numbers and symbols, from the platform's secure random
// generator (crypto.getRandomValues), not a predictable one. The password only
// fills the form; the app never stores it (Supabase Auth keeps the account).

const lower = "abcdefghijkmnopqrstuvwxyz"; // no l (looks like 1)
const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const digits = "23456789"; // no 0 or 1
const symbols = "!@#$%^&*-_=+?";
export const passwordClasses = [lower, upper, digits, symbols] as const;
const all = passwordClasses.join("");

type RandomSource = (array: Uint32Array<ArrayBuffer>) => void;

function secureSource(): RandomSource {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.getRandomValues)
    throw new Error("A secure random generator isn’t available here.");
  return (array) => {
    c.getRandomValues(array);
  };
}

/** A uniform random integer below `n` (rejection sampling, no bias). */
function randomBelow(n: number, random: RandomSource) {
  const limit = Math.floor(0x100000000 / n) * n;
  const box = new Uint32Array(1);
  for (;;) {
    random(box);
    if (box[0] < limit) return box[0] % n;
  }
}

/**
 * A random password of `length` (16 by default) with at least one lowercase
 * letter, uppercase letter, number and symbol, in a random order.
 */
export function generatePassword(
  length = 16,
  random: RandomSource = secureSource(),
) {
  const chars = passwordClasses.map(
    (set) => set[randomBelow(set.length, random)],
  );
  while (chars.length < length)
    chars.push(all[randomBelow(all.length, random)]);
  // Shuffle so the guaranteed characters aren't always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, random);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
