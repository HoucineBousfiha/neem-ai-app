/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { describe, it } from "node:test";

import { palette } from "../theme/palette.ts";
import { renderWebTokens, WEB_TOKENS_PATH } from "../theme/web-tokens.ts";
import ar from "../i18n/locales/ar.ts";
import en from "../i18n/locales/en.ts";
import fr from "../i18n/locales/fr.ts";
import { relativeImports, renderWebCopy, renderWebStrings, WEB_COPIES, WEB_COPY_DIR, WEB_STRINGS_DIR } from "./web-copies.ts";

// Fix any failure here with `npm run web:sync`, then commit the website's files with the change.
describe("website copies of the app's shared code", () => {
  it("has tokens.css up to date with the app's theme", () => {
    assert.equal(readFileSync(WEB_TOKENS_PATH, "utf8"), renderWebTokens(readFileSync("global.css", "utf8"), palette));
  });

  it("has every token in light and dark", () => {
    const css = renderWebTokens(readFileSync("global.css", "utf8"), palette);
    const names = (block: string) => [...block.matchAll(/--neem-[a-z0-9-]+/g)].map((match) => match[0]).sort();
    const [light, dark] = css.split(".dark {");
    assert.deepEqual(names(light), names(dark));
    assert.match(light, /--neem-canvas: rgb\(250 249 244\);/);
    assert.match(dark, /--neem-canvas: rgb\(11 17 14\);/);
  });

  it("has each copy up to date", () => {
    for (const path of WEB_COPIES) {
      assert.equal(readFileSync(join(WEB_COPY_DIR, path), "utf8"), renderWebCopy(path, readFileSync(join("src", path), "utf8")), path);
    }
  });

  it("has the marketplace strings up to date", () => {
    for (const [locale, strings] of Object.entries({ en, fr, ar })) {
      assert.equal(readFileSync(join(WEB_STRINGS_DIR, `${locale}.ts`), "utf8"), renderWebStrings(locale, strings.market), locale);
    }
  });

  it("copies everything the copies import (relatively), and nothing else", () => {
    const listed = new Set<string>(WEB_COPIES);
    for (const path of WEB_COPIES) {
      for (const specifier of relativeImports(readFileSync(join("src", path), "utf8"))) {
        const target = normalize(join(dirname(path), specifier));
        assert.ok(listed.has(target), `${path} imports ${specifier}: add ${target} to WEB_COPIES`);
      }
      assert.doesNotMatch(readFileSync(join("src", path), "utf8"), /from "@\//, `${path} uses the app's @/ alias: import relatively`);
    }
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));
    assert.ok(existsSync(WEB_COPY_DIR));
    assert.deepEqual(files(WEB_COPY_DIR).map((file) => relative(WEB_COPY_DIR, file)).sort(), [...listed].sort());
  });
});
