// Server-only: the words of a focused simulation (PLAN.md 7.15), from the app's own strings.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import type { FocusWords } from "../simulation-focus.ts";
import type { SkinConcern } from "../skin-concerns.ts";
import type { Locale } from "./simulation-prompts.ts";

const TEXTS = { en, fr, ar };

export const focusWords = (locale: Locale): FocusWords => TEXTS[locale].focusResult;
export const concernNames = (locale: Locale): Record<SkinConcern, string> => TEXTS[locale].skinConcerns;
