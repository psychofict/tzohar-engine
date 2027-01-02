// Two faults an axe scan of the demo build found on 29 December 2026: the privacy page's links were
// told apart from the words around them by colour alone, and the phone's form picker on the contact page had no name.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");

assert.match(read("src/app/[locale]/privacy/page.tsx"), /\[&_a\]:underline /, "privacy page links are underlined, not only coloured");

const contact = read("src/app/[locale]/contact/page.tsx");
const picker = /<select\b[\s\S]*?className="sm:hidden/.exec(contact)?.[0] ?? "";
assert.match(picker, /aria-label=\{t\("topic"\)\}/, "the contact page's phone picker is named in the page's language");
// Messages are the site's own copy and most sites carry English only. The reference build carries all five.
const inEngine = existsSync(join(__dirname, "..", "studio/engine.release.json"));
for (const locale of ["en", "ko", "fr", "ja", "zh"]) {
  if (!inEngine && !existsSync(join(__dirname, "..", `messages/${locale}.json`))) continue;
  assert.ok(JSON.parse(read(`messages/${locale}.json`)).contact.topic, `messages/${locale}.json has contact.topic`);
}

console.log("link-and-label: privacy links underlined, contact picker named");
