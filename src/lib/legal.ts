import { openBrowserAsync } from "expo-web-browser";

/** The minimum age to use Neem, as in the Terms (`website/lib/site.ts`); confirmed at sign-in. */
export const MINIMUM_AGE = 16;

// Hosted legal and support pages, set per environment in .env.
const LEGAL_URLS = {
  terms: process.env.EXPO_PUBLIC_TERMS_URL,
  privacy: process.env.EXPO_PUBLIC_PRIVACY_URL,
  support: process.env.EXPO_PUBLIC_SUPPORT_URL,
};

export function openLegalPage(page: keyof typeof LEGAL_URLS) {
  const url = LEGAL_URLS[page];
  if (!url) {
    console.warn(`EXPO_PUBLIC_${page.toUpperCase()}_URL is not set`);
    return;
  }
  void openBrowserAsync(url);
}
