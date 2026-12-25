import { ClerkProvider } from "@clerk/nextjs";
import { arSA, frFR } from "@clerk/localizations";

import { listCategories, listCities } from "@/lib/data/marketplace";
import type { Locale } from "@/lib/i18n";
import { currentCity } from "@/lib/market/city";
import { marketStrings } from "@/lib/market/strings";

import { MarketProvider } from "./context";
import { Frame, MarketHeader } from "./header";
import { MarketFooter } from "./market-footer";

/**
 * The marketplace's frame in one language (PLAN.md 7.6): header, page, footer. Buying needs no
 * account; Clerk is here so someone signed in finds their cart and orders from the app.
 */
export async function MarketArea({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const [strings, cities, categories, city] = await Promise.all([marketStrings(locale), listCities(locale), listCategories(locale), currentCity()]);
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
        // Accounts are made in the app (age and terms are confirmed there); guests buy without one.
        options: { logoImageUrl: "/icon.svg" },
        elements: { footerAction: { display: "none" } },
      }}>
      <MarketProvider locale={locale} strings={strings} city={city} cities={cities} categories={categories}>
        <Frame>
          <MarketHeader />
          <main id="content" className="flex-1 pt-4 pb-14 md:pt-6">
            {children}
          </main>
          <MarketFooter />
        </Frame>
      </MarketProvider>
    </ClerkProvider>
  );
}
