// Copied from src/shared/marketplace/phone.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Moroccan phone numbers, as buyers and shops type them ("06 12 34 56 78", "+212 6…", "00212 6…").
// Stored in E.164 (+2126XXXXXXXX), so the same number always matches and WhatsApp links work. Pure.

/**
 * The number in E.164, or null when it isn't a Moroccan mobile or landline number
 * (mobiles start with 6 or 7, landlines with 5, after the 0 or +212).
 */
export function normalizeMoroccanPhone(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "");
  const national = digits.startsWith("+212")
    ? digits.slice(4)
    : digits.startsWith("00212")
      ? digits.slice(5)
      : digits.startsWith("212") && digits.length === 12
        ? digits.slice(3)
        : digits.startsWith("0")
          ? digits.slice(1)
          : null;
  if (national === null || !/^[567]\d{8}$/.test(national)) return null;
  return `+212${national}`;
}

/** wa.me wants the number without "+". */
export const whatsappUrl = (e164: string, text?: string) =>
  `https://wa.me/${e164.replace(/^\+/, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export const telUrl = (e164: string) => `tel:${e164}`;

/** "+212612345678" → "06 12 34 56 78", the way Moroccans read a number. */
export function formatMoroccanPhone(e164: string): string {
  const national = e164.startsWith("+212") ? `0${e164.slice(4)}` : e164;
  return national.length === 10 ? national.replace(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4 $5") : national;
}
