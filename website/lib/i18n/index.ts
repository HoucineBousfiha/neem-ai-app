import { ar } from "./dict/ar";
import { type Dict, en } from "./dict/en";
import { fr } from "./dict/fr";
import type { Locale } from "./config";

export * from "./config";
export type { Dict };

const DICTS: Record<Locale, Dict> = { en, fr, ar };

export const getDict = (locale: Locale) => DICTS[locale];

/** Fills {name} placeholders: fmt("Day {n}", { n: 30 }). */
export function fmt(text: string, values: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
