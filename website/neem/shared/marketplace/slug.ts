// Copied from src/shared/marketplace/slug.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// URL slugs for products, shops, brands and categories (web pages and share links). Pure.

/**
 * "La Roche-Posay Anthelios UVMune 400 SPF50+" → "la-roche-posay-anthelios-uvmune-400-spf50".
 * Accents are dropped; text with no Latin letters or digits (an Arabic-only shop name) gives "",
 * so callers fall back to an id-based slug.
 */
export function slugify(text: string, maxLength = 80): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}

/** A slug that stays unique: the base, or the base plus a short suffix (e.g. part of the row's id). */
export const slugWithSuffix = (base: string, suffix: string) => (base ? `${base}-${suffix}` : suffix);
