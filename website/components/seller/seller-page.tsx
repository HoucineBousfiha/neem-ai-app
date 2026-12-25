import { ClerkProvider } from "@clerk/nextjs";
import { arSA, frFR } from "@clerk/localizations";
import type { Metadata } from "next";

import { listCategories, listCities } from "@/lib/data/marketplace";
import type { Locale } from "@/lib/i18n";
import { sellerStrings } from "@/lib/seller/strings";

import { SellerApp, type SellerSection } from "./seller-app";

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
      localization={locale === "fr" ? frFR : locale === "ar" ? arSA : undefined}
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
        // Shops sign in with the account they use in the app: no sign-up from here.
        options: { logoImageUrl: "/icon.svg" },
        // The seller logo already stands above the card.
        elements: { footerAction: { display: "none" }, logoBox: { display: "none" } },
      }}>
      <SellerApp locale={locale} strings={strings} cities={cities} categories={categories}>
        {children}
      </SellerApp>
    </ClerkProvider>
  );
}
