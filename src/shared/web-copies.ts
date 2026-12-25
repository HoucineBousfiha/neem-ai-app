// The app code the website uses, copied into website/neem/ by `npm run web:sync` (PLAN.md 7.3): the
// Drizzle schema (for public reads), the types it names and the shared marketplace rules. Copies,
// not imports, because the website builds on its own (OpenNext finds a project by its lockfile, and
// Cloudflare builds only website/). Paths keep their place under src/, so relative imports still
// work. A test fails while a copy is stale. Pure: the script reads and writes the files.

export const WEB_COPY_DIR = "website/neem";

/** Under src/. Add a file here when a copied one starts importing it. */
export const WEB_COPIES = [
  "db/schema.ts",
  "lib/assistant-types.ts",
  "lib/face-framing.ts",
  "lib/product-analysis.ts",
  "lib/reference-inventory.ts",
  "lib/routine-schedule.ts",
  "lib/simulation-plan.ts",
  "lib/skin-concerns.ts",
  "lib/skin-profile.ts",
  "shared/marketplace/cart.ts",
  "shared/marketplace/catalog-edit.ts",
  "shared/marketplace/corrections.ts",
  "shared/marketplace/delivery.ts",
  "shared/marketplace/index.ts",
  "shared/marketplace/listing.ts",
  "shared/marketplace/seller-orders.ts",
  "shared/marketplace/reviews.ts",
  "shared/marketplace/localized.ts",
  "shared/marketplace/money.ts",
  "shared/marketplace/order-status.ts",
  "shared/marketplace/recommend.ts",
  "shared/marketplace/phone.ts",
  "shared/marketplace/returns.ts",
  "shared/marketplace/verification.ts",
  "shared/marketplace/team.ts",
  "shared/marketplace/shop-form.ts",
  "shared/marketplace/slug.ts",
] as const;

/**
 * The app's marketplace strings (`market` in src/i18n/locales), written for the website's seller pages
 * so both say the same thing in the same three languages. One file per language.
 */
export const WEB_STRINGS_DIR = "website/lib/i18n/app";
export const WEB_STRING_LOCALES = ["en", "fr", "ar"] as const;

/** The website's copy of one language's `market` strings. */
export function renderWebStrings(locale: string, market: unknown) {
  return `// Copied from src/i18n/locales/${locale}.ts (market) by \`npm run web:sync\` in the app. Do not edit: change the app's strings.\nconst market = ${JSON.stringify(market, null, 2)};\n\nexport default market;\n`;
}

/** The copy of src/<path>: the same code under a do-not-edit line. */
export function renderWebCopy(path: string, source: string) {
  return `// Copied from src/${path} by \`npm run web:sync\` in the app. Do not edit: change the app's file.\n${source}`;
}

/** The relative imports of a file ("./x.ts", "../lib/y.ts"), to check every one is copied too. */
export function relativeImports(source: string) {
  return [...source.matchAll(/from "(\.{1,2}\/[^"]+)"/g)].map((match) => match[1]);
}
