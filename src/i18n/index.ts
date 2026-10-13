import { reloadAppAsync } from "expo";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { I18nManager, Platform } from "react-native";

import { readPreferences, writePreferences } from "@/lib/preferences";

import ar from "./locales/ar";
import en from "./locales/en";
import fr from "./locales/fr";

export const LANGUAGES = [
  { code: "en", nativeName: "English" },
  { code: "fr", nativeName: "Français" },
  { code: "ar", nativeName: "العربية" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

const RTL_LANGUAGES: readonly Language[] = ["ar"];

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((l) => l.code === value);
}

function deviceLanguage(): Language {
  const tag = Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0];
  return isLanguage(tag) ? tag : "en";
}

const i18n = createInstance();

const saved = readPreferences().language;
const initial: Language = isLanguage(saved) ? saved : deviceLanguage();

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr }, ar: { translation: ar } },
  lng: initial,
  fallbackLng: "en",
  initAsync: false,
  interpolation: { escapeValue: false },
});

/** Layout direction only changes after a restart, so apply it now and reload if it differs. */
function applyDirection(language: Language) {
  // Native only: release builds also load this on web/Node to export the API routes, where
  // I18nManager.isRTL is undefined and there is no app to reload.
  if (Platform.OS === "web") return false;
  // Expo Go owns the layout direction and ignores forceRTL, so reloading would loop forever.
  // Arabic text still shows there, in a left-to-right layout; test RTL in a development build.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false;
  const rtl = RTL_LANGUAGES.includes(language);
  if (I18nManager.isRTL === rtl) return false;
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return true;
}

if (applyDirection(initial)) {
  void reloadAppAsync("Apply layout direction");
}

/** True when switching to `language` flips the layout direction, which restarts the app. */
export function changesDirection(language: Language) {
  return I18nManager.isRTL !== RTL_LANGUAGES.includes(language);
}

export async function setLanguage(language: Language) {
  writePreferences({ language });
  await i18n.changeLanguage(language);
  if (applyDirection(language)) {
    await reloadAppAsync("Language direction changed");
  }
}

export function currentLanguage(): Language {
  return isLanguage(i18n.language) ? i18n.language : "en";
}

export default i18n;
