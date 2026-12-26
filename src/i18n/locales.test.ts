/// <reference types="node" />
// TypeScript already makes French and Arabic carry every English key; this checks what is inside:
// the same {{placeholders}} and <tags>, and no text left empty.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import ar from "./locales/ar.ts";
import en from "./locales/en.ts";
import fr from "./locales/fr.ts";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = "", out = new Map<string, string>()) {
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") out.set(prefix + key, value);
    else flatten(value, `${prefix}${key}.`, out);
  }
  return out;
}
const slots = (text: string) => [...text.matchAll(/\{\{\s*(\w+)|<(\w+)>/g)].map((match) => match[1] ?? match[2]).sort();
/** Arabic says "one shop" without the digit, so its "one" forms may leave the count out. */
const countSpelledOut = (key: string) => /(_one|One)$/.test(key);

describe("translations", () => {
  const english = flatten(en as Tree);
  for (const [name, tree] of [["French", fr], ["Arabic", ar]] as const) {
    it(`${name} keeps every placeholder and leaves nothing empty`, () => {
      const translated = flatten(tree as Tree);
      for (const [key, text] of english) {
        const other = translated.get(key) ?? "";
        if (text.trim()) assert.ok(other.trim(), `${name} is empty: ${key}`);
        const expected = countSpelledOut(key) && !other.includes("{{count}}") ? slots(text).filter((slot) => slot !== "count") : slots(text);
        assert.deepEqual(slots(other), expected, `${name}: ${key}`);
      }
    });
  }
});
