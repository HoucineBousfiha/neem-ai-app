import type { TFunction } from "i18next";

import { addDays, toDateKey } from "@/lib/routine-schedule";

// Times in a chat, in the app's language (Western digits in Arabic, as everywhere).
const tag = (language: string) => (language.startsWith("ar") ? "ar-u-nu-latn" : language);

/** "9:41". */
export const chatTime = (iso: string, language: string) => new Date(iso).toLocaleTimeString(tag(language), { hour: "numeric", minute: "2-digit" });

export const sameDay = (a: string, b: string) => toDateKey(new Date(a)) === toDateKey(new Date(b));

/** "Today", "Yesterday" or "12 Oct" (with the year once it is another). */
export function chatDay(iso: string, t: TFunction, language: string) {
  const date = new Date(iso);
  const today = toDateKey(new Date());
  const day = toDateKey(date);
  if (day === today) return t("inbox.today");
  if (day === addDays(today, -1)) return t("inbox.yesterday");
  return date.toLocaleDateString(tag(language), { day: "numeric", month: "short", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" as const }) });
}
