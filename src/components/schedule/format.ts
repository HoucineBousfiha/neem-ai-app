import type { DateKey } from "@/lib/routine-schedule";
import { currentLanguage } from "@/i18n";

/** Midday local time on that day, so no time zone moves it to a neighbouring date. */
const toDate = (key: DateKey) => new Date(`${key}T12:00:00`);

// Arabic keeps Latin digits, as elsewhere in the app.
const locale = () => {
  const language = currentLanguage();
  return language === "ar" ? "ar-u-nu-latn" : language;
};

/** "Tuesday 13 October" */
export const formatLongDay = (key: DateKey) =>
  toDate(key).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });

/** "Wednesday" */
export const formatWeekday = (key: DateKey) => toDate(key).toLocaleDateString(locale(), { weekday: "long" });

/** "October 14" */
export const formatMonthDay = (key: DateKey) => toDate(key).toLocaleDateString(locale(), { day: "numeric", month: "long" });

/** "Oct 14" */
export const formatShortDay = (key: DateKey) => toDate(key).toLocaleDateString(locale(), { day: "numeric", month: "short" });

/** "13" */
export const formatDayNumber = (key: DateKey) => toDate(key).toLocaleDateString(locale(), { day: "numeric" });

/** A reminder time in the app language, e.g. "8:00 AM" or "08:00" (Latin digits in Arabic). */
export const formatTime = (minutes: number) =>
  new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60).toLocaleTimeString(locale(), {
    hour: "numeric",
    minute: "2-digit",
  });

/** A clock time in the app language, e.g. "2:32 PM" or "14:32" (Latin digits in Arabic). */
export const formatClock = (date: Date) => date.toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
