// The app code the website uses, copied into website/neem/ by `npm run web:sync` (PLAN.md 7.3): the
// Drizzle schema (for public reads), the types it names and the shared marketplace rules. Copies,
// not imports, because the website builds on its own (OpenNext finds a project by its lockfile, and
// Cloudflare builds only website/). Paths keep their place under src/, so relative imports still
// work; the app's "@/" alias becomes the website's "@neem/". The catalog's queries are copied too, so
// both sides read prices and stock the same way: "@/db" is the one import the website answers itself,
// with its read-only connection (website/lib/data/neem-db.ts). A test fails while a copy is stale. Pure: the script reads and writes the files.

export const WEB_COPY_DIR = "website/neem";

/** Under src/. Add a file here when a copied one starts importing it. */
export const WEB_COPIES = [
  "components/brand/neem-mark-paths.ts",
  "db/schema.ts",
  "lib/assistant-types.ts",
  "lib/face-framing.ts",
  "lib/marketplace/offer-choice.ts",
  "lib/product-analysis.ts",
  "lib/reference-inventory.ts",
  "lib/routine-schedule.ts",
  "lib/server/marketplace/catalog.ts",
  "lib/server/marketplace/follows.ts",
  "lib/server/marketplace/visits.ts",
  "lib/server/marketplace/product-reviews.ts",
  "lib/server/marketplace/search-read.ts",
  "lib/simulation-focus.ts",
  "lib/simulation-plan.ts",
  "lib/skin-concerns.ts",
  "lib/skin-profile.ts",
  "lib/user-name.ts",
  "shared/alert-time.ts",
  "shared/kept-copies.ts",
  "shared/marketplace/area.ts",
  "shared/marketplace/bulk.ts",
  "shared/marketplace/chat.ts",
  "shared/marketplace/daily-email.ts",
  "shared/marketplace/cart.ts",
  "shared/marketplace/cart-view.ts",
  "shared/marketplace/catalog-edit.ts",
  "shared/marketplace/corrections.ts",
  "shared/marketplace/delivery.ts",
  "shared/marketplace/index.ts",
  "shared/marketplace/listing.ts",
  "shared/marketplace/product-draft.ts",
  "shared/marketplace/sales.ts",
  "shared/marketplace/seller-orders.ts",
  "shared/marketplace/reviews.ts",
  "shared/marketplace/localized.ts",
  "shared/marketplace/money.ts",
  "shared/marketplace/nearest-city.ts",
  "shared/marketplace/order-safety.ts",
  "shared/marketplace/order-status.ts",
  "shared/marketplace/order-view.ts",
  "shared/marketplace/recommend.ts",
  "shared/marketplace/phone.ts",
  "shared/marketplace/promotions.ts",
  "shared/marketplace/reports.ts",
  "shared/marketplace/try-code.ts",
  "shared/marketplace/returns.ts",
  "shared/marketplace/verification.ts",
  "shared/marketplace/team.ts",
  "shared/marketplace/shop-form.ts",
  "shared/marketplace/search-words.ts",
  "shared/marketplace/slug.ts",
  "shared/live/client.ts",
  "shared/live/presence.ts",
  "shared/live/protocol.ts",
  "shared/zip.ts",
] as const;

/**
 * The app's marketplace strings (`market`, `skinConcerns`, `alerts` and `report` in src/i18n/locales), written for the
 * website's marketplace and seller pages so both say the same thing in the same three languages. One
 * file per language.
 */
export const WEB_STRINGS_DIR = "website/lib/i18n/app";
export const WEB_STRING_LOCALES = ["en", "fr", "ar"] as const;

/** The app's words for a signed-in person's own pages on the website (Profile, Notifications, Settings, My skin). */
const PERSONAL = ["notifications", "inbox", "profile", "editProfile", "changePassword", "privacyCenter", "menu", "history", "schedule", "routinePage", "simulation", "productCategories", "weekdays"] as const;

/** The website's copy of one language's `market`, `skinConcerns`, `alerts` and `report` strings. */
export function renderWebStrings(locale: string, strings: Record<"market" | "skinConcerns" | "alerts" | "report" | "emailAuth" | "authErrors" | "auth" | (typeof PERSONAL)[number], unknown>) {
  const part = (name: string, value: unknown) => `const ${name} = ${JSON.stringify(value, null, 2)};\n`;
  const account = { ...(strings.auth as object), ...(strings.emailAuth as object), errors: strings.authErrors };
  return `// Copied from src/i18n/locales/${locale}.ts (market, skinConcerns, alerts, report, and the sign-in screens' as account, a person's own pages as personal) by \`npm run web:sync\` in the app. Do not edit: change the app's strings.\n${part("market", strings.market)}\nexport ${part("skinConcerns", strings.skinConcerns)}\nexport ${part("alerts", strings.alerts)}\nexport ${part("report", strings.report)}\nexport ${part("account", account)}\nexport ${part("personal", Object.fromEntries(PERSONAL.map((name) => [name, strings[name]])))}\nexport default market;\n`;
}

/** The copy of src/<path>: the same code under a do-not-edit line, with the website's alias. */
export function renderWebCopy(path: string, source: string) {
  return `// Copied from src/${path} by \`npm run web:sync\` in the app. Do not edit: change the app's file.\n${source.replaceAll('from "@/', 'from "@neem/')}`;
}

/** The relative imports of a file ("./x.ts", "../lib/y"), to check every one is copied too. */
export function relativeImports(source: string) {
  return [...source.matchAll(/from "(\.{1,2}\/[^"]+)"/g)].map((match) => match[1]);
}

/** The "@/" imports of a file, as paths under src/ ("db/schema"), but for "@/db": the website has its own. */
export function aliasImports(source: string) {
  return [...source.matchAll(/from "@\/([^"]+)"/g)].map((match) => match[1]).filter((path) => path !== "db");
}

/** Whether an import path (under src/, with or without its extension, or a folder's index) is a copied file. */
export function isCopied(target: string) {
  const listed = WEB_COPIES as readonly string[];
  return [target, `${target}.ts`, `${target}/index.ts`].some((path) => listed.includes(path));
}
