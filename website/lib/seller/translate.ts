// Reading the seller area's strings, in the browser too (the strings themselves come from the server,
// one language per page: lib/seller/strings.ts).

import type marketEn from "@/lib/i18n/app/en";
import type { alerts, skinConcerns } from "@/lib/i18n/app/en";

import type { AuthStrings } from "@/lib/auth-strings";

import type { WebStrings } from "./strings";

export type MarketStrings = typeof marketEn;
export type SellerStrings = { market: MarketStrings; alerts: typeof alerts; skinConcerns: typeof skinConcerns; web: WebStrings; auth: AuthStrings };

/**
 * `t("market.sellerOrders.confirmWithin", { hours: 5 })`: the text at a dotted path, with its
 * i18next-style `{{name}}` placeholders filled. A missing path shows the path, as i18next does.
 */
export function translate(strings: object, path: string, values: Record<string, string | number> = {}) {
  let node: unknown = strings;
  for (const key of path.split(".")) node = node && typeof node === "object" ? (node as Record<string, unknown>)[key] : undefined;
  if (typeof node !== "string") return path;
  return node.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
