// Copied from src/shared/marketplace/try-code.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The code of a product found on the website, typed in the app to see it on oneself (PLAN.md 7.15):
// six characters from the product's id (product_try_code in the database), shown as "A1B 2C3".

const LENGTH = 6;
/** The code uses 0-9 and A-F; what people read or type for them instead. */
const MISREAD: Record<string, string> = { O: "0", Q: "0", I: "1", L: "1", S: "5", Z: "2", G: "6" };

/** What was typed, as the code is kept; null until it is one. */
export function readTryCode(typed: string): string | null {
  const code = [...typed.toUpperCase().replace(/[^A-Z0-9]/g, "")].map((char) => MISREAD[char] ?? char).join("");
  return code.length === LENGTH && /^[0-9A-F]+$/.test(code) ? code : null;
}

export const showTryCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** The product in a hand-over link: the website's `/try/<slug>` (any language) or the app's own; null for anything else. */
export function readTryLink(link: string): string | null {
  const match = /^(?:https?:\/\/[^/?#]+(?:\/(?:fr|ar))?|[a-z][a-z0-9+.-]*:\/)\/try\/([a-z0-9][a-z0-9-]{0,119})\/?(?:[?#].*)?$/i.exec(link.trim());
  return match ? match[1].toLowerCase() : null;
}
