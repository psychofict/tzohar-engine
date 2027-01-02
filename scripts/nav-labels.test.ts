/**
 * The mobile bottom bar and the research menu read in the page's language. The bar wrote
 * "Home", "Music", "Members" and "Contact" in all five languages, and the research menu's own words
 * stayed English in the other four files.
 * Run: npx --yes tsx scripts/nav-labels.test.ts
 */
import { existsSync, readFileSync } from "node:fs";

let fails = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) fails++;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${ok || !detail ? "" : `\n      ${detail}`}`);
};
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const nav = (locale: string) => (JSON.parse(read(`messages/${locale}.json`)) as { nav: Record<string, string> }).nav;

const bar = read("src/components/BottomNav.tsx");
const coreKeys = [...bar.matchAll(/labelKey: "(\w+)"/g)].map((m) => m[1]).filter((k) => !/\|/.test(k));
check("every core link of the bar names a message key", ["home", "music", "ai", "influence", "membership", "contact"].every((k) => coreKeys.includes(k)), coreKeys.join());
check("the bar has no label of its own for a core link", !/label: "[A-Za-z]/.test(bar));
check("the bar reads the words from the nav messages", /useTranslations\("nav"\)/.test(bar) && /item\.labelKey \? t\(item\.labelKey\) : item\.label/.test(bar));

// The words the bar and the research menu use. A word that is the same in that language is listed here.
const WORDS = ["home", "music", "ai", "influence", "membership", "contact", "research", "researchOverview", "researchInterests", "researchPublications", "researchCredentials", "publications", "singles", "engagements", "innovation", "biography"];
const SAME: Record<string, string[]> = {
  fr: ["influence", "contact", "publications", "researchPublications", "singles", "innovation"],
  ja: ["ai"],
  ko: ["ai", "singles"],
  zh: ["ai", "singles"],
};
// A site's messages are its own copy, so only the reference build, in the engine, is held to these words.
if (existsSync(new URL("../studio/engine.release.json", import.meta.url))) {
  const en = nav("en");
  for (const locale of ["fr", "ja", "ko", "zh"]) {
    const words = nav(locale);
    const english = WORDS.filter((k) => !words[k] || (words[k] === en[k] && !SAME[locale].includes(k)));
    check(`${locale}: the menu words are not left in English`, english.length === 0, english.map((k) => `${k}=${words[k]}`).join(", "));
  }
} else {
  console.log("  - skipped: the menu words are this site's own copy");
}

if (fails) {
  console.error(`\n${fails} check${fails === 1 ? "" : "s"} failed`);
  process.exit(1);
}
console.log("\nall checks passed");
