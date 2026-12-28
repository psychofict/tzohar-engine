// A new post's address in plain a to z. The letters are plain data (address-spelling.json), so code in any
// language can read them. The address of a saved post is never spelled again.
import table from "./address-spelling.json";

const LETTERS: Record<string, string> = table.letters;
const { initials, vowels, finals, finalsBeforeVowel } = table.hangul;

/** Where ㅇ and ㄹ sit among the initials, and ㄹ among the finals. */
const SILENT = 11;
const R_INITIAL = 5;
const L_FINAL = 8;
/** Built from a string: the engine's ES2017 compiler target refuses `\p` in a regex literal. */
const SYMBOLS = new RegExp("\\p{So}", "gu");

/** A Korean syllable's three parts, by Unicode's own arithmetic; null for any other character. */
function syllable(ch: string | undefined) {
  const n = (ch?.charCodeAt(0) ?? 0) - 0xac00;
  if (n < 0 || n >= 11172) return null;
  return { initial: Math.floor(n / 588), vowel: Math.floor((n % 588) / 28), final: n % 28 };
}

/**
 * Lower case, accents off, the table's letters spelled out, Korean by Revised Romanization one syllable at a time: a
 * final before a silent ㅇ carries over (달이 is dari) and ㄹㄹ is "ll". Other sound changes between syllables are not
 * applied (신라 is sinra); the writer can type the address instead. Everything else comes back unchanged.
 */
export function spellAddress(input: string): string {
  // NFKD splits é into e and a mark to drop, and splits Korean syllables too; NFC joins those again.
  // A symbol is never part of an address, and NFKD would turn ™ into the letters "tm".
  const spaced = input.replace(SYMBOLS, " ").toLowerCase();
  // NFKD also turns styled letters (𝐓𝐡𝐚𝐧𝐝𝐢) into capitals, so lower case once more.
  const chars = [...spaced.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase()];
  return chars
    .map((ch, i) => {
      const s = syllable(ch);
      if (!s) return LETTERS[ch] ?? ch;
      const doubleL = s.initial === R_INITIAL && syllable(chars[i - 1])?.final === L_FINAL;
      const carries = syllable(chars[i + 1])?.initial === SILENT;
      return (doubleL ? "l" : initials[s.initial]) + vowels[s.vowel] + (carries ? finalsBeforeVowel : finals)[s.final];
    })
    .join("");
}

/** Title → post address, matching the schema's `^[a-z0-9]+(-[a-z0-9]+)*$`. */
export function postAddress(title: string): string {
  return (
    spellAddress(title)
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80)
      // The cut can land on a hyphen, which the schema refuses.
      .replace(/-+$/, "")
  );
}
