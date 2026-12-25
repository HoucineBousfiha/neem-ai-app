import { translate } from "@/lib/seller/translate";

import type { MarketPageStrings } from "./strings";

export type T = (path: string, values?: Record<string, string | number>) => string;

/** `t("product.from", { price })` over the app's strings, `web("signIn")` over the website's own. */
export const translators = (strings: MarketPageStrings) => ({
  t: ((path, values) => translate(strings.market, path, values)) as T,
  web: (key: keyof MarketPageStrings["web"], values?: Record<string, string | number>) => translate(strings.web, key, values),
  concern: (id: string) => strings.concerns[id] ?? id,
});

/** "50 ml" and other Latin runs inside an Arabic line keep their own order. */
export const isolate = (text: string) => `\u2068${text}\u2069`;
