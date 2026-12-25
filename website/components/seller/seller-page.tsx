import { ClerkProvider } from "@clerk/nextjs";
import { arSA, frFR } from "@clerk/localizations";
import type { Metadata } from "next";

import { listCategories, listCities } from "@/lib/data/marketplace";
import type { Locale } from "@/lib/i18n";
import { sellerStrings } from "@/lib/seller/strings";

import { SellerApp, type SellerSection } from "./seller-app";

/** Clerk's forms in the page's language, with the hints its own translations leave in English. */
const CLERK_WORDS = {
  en: undefined,
  fr: { ...frFR, formFieldInputPlaceholder__emailAddress: "Votre adresse e-mail", formFieldInputPlaceholder__password: "Votre mot de passe", formFieldInputPlaceholder__signUpPassword: "Choisissez un mot de passe" },
  ar: { ...arSA, formFieldInputPlaceholder__emailAddress: "أدخل بريدك الإلكتروني", formFieldInputPlaceholder__password: "أدخل كلمة المرور", formFieldInputPlaceholder__signUpPassword: "اختر كلمة مرور" },
};

/** The tab title, in the page's language; never indexed (signed-in pages). */
export async function sellerMetadata(locale: Locale, section: SellerSection): Promise<Metadata> {
  const { web } = await sellerStrings(locale);
  return { title: { absolute: `${web.nav[section]} · Neem ${web.area}` }, robots: { index: false, follow: false } };
}

/**
 * The seller area's layout in one language (PLAN.md 7.6): the strings picked here on the server,
 * Clerk's sign-in in the same language and the site's colours, then the client app around the section.
 */
export async function SellerArea({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const [strings, cities, categories] = await Promise.all([sellerStrings(locale), listCities(locale), listCategories(locale)]);
  return (
    <ClerkProvider
      localization={CLERK_WORDS[locale]}
      appearance={{
        variables: {
          colorPrimary: "var(--brand)",
          colorPrimaryForeground: "var(--on-brand)",
          colorBackground: "var(--surface)",
          colorForeground: "var(--heading)",
          colorMutedForeground: "var(--foreground-muted)",
          colorInput: "var(--surface-muted)",
          colorInputForeground: "var(--foreground)",
          colorNeutral: "var(--foreground)",
          borderRadius: "14px",
          fontFamily: "var(--font-sans)",
        },
        options: { logoImageUrl: "/icon.svg" },
        // The seller logo already stands above the card, and the way to the other form under it, in the page's words.
        elements: { footerAction: { display: "none" }, logoBox: { display: "none" } },
      }}>
      <SellerApp locale={locale} strings={strings} cities={cities} categories={categories}>
        {children}
      </SellerApp>
    </ClerkProvider>
  );
}
