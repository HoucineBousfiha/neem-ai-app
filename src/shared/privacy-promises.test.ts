import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

// The Privacy Policy makes promises about code far from it: these fail when one stops being true.

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const sources = (folder: string): string[] =>
  readdirSync(new URL(folder, root), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts"))
    .map((entry) => `${entry.parentPath}/${entry.name}`);

test("every cookie the website sets is named in the policy, in each language", () => {
  const code = ["website/lib", "website/components"].flatMap(sources).map((path) => readFileSync(path, "utf8"));
  const names = code.flatMap((text) => [...text.matchAll(/_COOKIE = "([^"]+)"/g)].map((match) => match[1]));
  assert.ok(names.includes("neem_city"));
  for (const locale of ["en", "fr", "ar"]) {
    const policy = read(`website/content/legal/privacy/${locale}.tsx`);
    for (const name of names) assert.ok(policy.includes(`>${name}</bdi>`), `${name} is missing from the ${locale} policy`);
  }
  // A cookie set anywhere else must be added to the policy, and here.
  const setters = code.filter((text) => /document\.cookie = /.test(text));
  assert.equal(setters.length, 2);
});

test("the city cookies last 6 months at most, as the policy says", () => {
  const days = /CITY_COOKIE_SECONDS = (\d+) \* 24 \* 60 \* 60;/.exec(read("website/lib/market/city-cookie.ts"))?.[1];
  assert.ok(days && Number(days) <= 181, `${days} days`);
  for (const [locale, words] of [["en", "6 months"], ["fr", "6 mois"], ["ar", "6 أشهر"]]) {
    assert.equal(read(`website/content/legal/privacy/${locale}.tsx`).split(`>${words}</td>`).length - 1, 2, locale);
  }
});

test("the position never leaves the device: the place is never named by Apple or Google", () => {
  for (const path of sources("src")) assert.doesNotMatch(readFileSync(path, "utf8"), /reverseGeocodeAsync|geocodeAsync/, path);
});
