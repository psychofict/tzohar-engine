/**
 * A new post's address spells accented and Korean titles. Before, "Crème Brûlée & Co." made
 * "cr-me-br-l-e-co", "Straße" made "stra-e" and a Korean title made nothing.
 *
 * The post editor belongs to the CRM, so a site with the CRM off has neither it nor the spelling,
 * and this skips with a note.
 * Run: npm run test:address-spelling
 */
import { existsSync, readFileSync } from "node:fs";
import { postSchema } from "../packages/schema/src/content/posts";

let fails = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) fails++;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${ok || !detail ? "" : `\n      ${detail}`}`);
};

const url = (p: string) => new URL(`../${p}`, import.meta.url);
const read = (p: string) => readFileSync(url(p), "utf8");

const LIB = "src/lib/address-spelling.ts";
const TABLE = "packages/schema/src/address-spelling.json";
const EDITOR = "src/app/admin/(app)/posts/PostEditor.tsx";

type Spelling = { spellAddress: (s: string) => string; postAddress: (s: string) => string; typedAddress: (s: string) => string };
type Table = { letters: Record<string, string>; hangul: Record<"initials" | "vowels" | "finals" | "finalsBeforeVowel", string[]> };

async function main() {
  const missing = [LIB, EDITOR].filter((f) => !existsSync(url(f)));
  if (missing.length) {
    const { site } = await import("../src/config/site");
    const needed = existsSync(url("studio/engine.release.json")) || (site.modules as readonly string[]).includes("crm");
    if (needed) check("the post editor and its spelling are here", false, `missing: ${missing.join(", ")}`);
    else console.log("  - skipped: the CRM is off on this site");
    return;
  }

  // A plain string, so the type checker does not resolve it in a site without the CRM.
  const lib = "../src/lib/address-spelling";
  const { spellAddress, postAddress, typedAddress } = (await import(lib)) as Spelling;
  const table = JSON.parse(read(TABLE)) as Table;
  const { titles } = JSON.parse(read("scripts/fixtures/address-titles.json")) as { titles: { title: string; address: string }[] };

  console.log("the titles");
  for (const { title, address } of titles) {
    const got = postAddress(title);
    check(`"${title}" is "${address}"`, got === address, `got "${got}"`);
    check(`  typed with separate accent marks`, postAddress(title.normalize("NFD")) === address);
    check(`  typed in capitals`, postAddress(title.toUpperCase()) === address);
    check(`  an address spelled again stays as it is`, postAddress(address) === address);
    if (address) check(`  the schema accepts it`, postSchema.shape.slug.safeParse(address).success);
  }

  console.log("the post rules");
  check("a leading digit stays", postAddress("7th Sun") === "7th-sun");
  const cut = postAddress(`${"a".repeat(79)} records`);
  check("the cut at 80 leaves no hyphen at the end", cut === "a".repeat(79), `got "${cut}"`);
  check("a long Korean title is cut to an address the schema accepts", postSchema.shape.slug.safeParse(postAddress("서울 레코드 ".repeat(20))).success);

  console.log("the table");
  for (const [letter, spelling] of Object.entries(table.letters)) {
    const lost = !/^[a-z]+$/.test(letter.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""));
    check(
      `${letter} is spelled ${spelling}`,
      /^[a-z]+$/.test(spelling) && letter === letter.toLowerCase() && lost && spellAddress(letter.toUpperCase()) === spelling,
    );
  }
  const { initials, vowels, finals, finalsBeforeVowel } = table.hangul;
  check("the Korean parts are all there", [initials, vowels, finals, finalsBeforeVowel].map((a) => a.length).join() === "19,21,28,28");
  let unspelled = 0;
  for (let cp = 0xac00; cp <= 0xd7a3; cp++) if (!/^[a-z]+$/.test(spellAddress(String.fromCodePoint(cp)))) unspelled++;
  check("every Korean syllable has a spelling in a to z", unspelled === 0, `${unspelled} without one`);

  console.log("typed key by key");
  const typed = (keys: string) => [...keys].reduce((value, key) => typedAddress(value + key), "");
  for (const [keys, address] of [["my-post", "my-post"], ["My Post", "my-post"], ["kopje's", "kopjes"], ["a--b", "a-b"], ["-lead", "lead"], ["Crème brûlée", "creme-brulee"]]) {
    check(`"${keys}" typed stays "${address}"`, typed(keys) === address, `got "${typed(keys)}"`);
  }
  check("the hyphen just typed is still there", typed("my-") === "my-", `got "${typed("my-")}"`);
  check("no hyphen is added past 80 characters", typed(`${"a".repeat(80)} `) === "a".repeat(80));

  console.log("the post editor");
  const editor = read(EDITOR);
  check("the address follows the title of a new post only", /useState\(!isNew\)/.test(editor) && /slugLocked \? \{\} : \{ slug: postAddress\(title\) \}/.test(editor));
  check("a typed address is spelled the same way", editor.includes('set("slug", typedAddress(e.target.value))'));
  check("leaving the field drops a hyphen left at the end, and spells nothing again", editor.includes('onBlur={() => set("slug", draft.slug.replace(/-+$/, ""))}'));
  check("the editor has no rule of its own", !editor.includes("[^a-z0-9]"));
}

main().then(() => {
  if (fails) {
    console.error(`\n${fails} check${fails === 1 ? "" : "s"} failed`);
    process.exit(1);
  }
  console.log("\nall checks passed");
});
