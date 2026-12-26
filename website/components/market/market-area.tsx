import { ClerkArea } from "@/components/clerk-area";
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
    <ClerkArea locale={locale}>
      <MarketProvider locale={locale} strings={strings} city={city} cities={cities} categories={categories}>
        <Frame>
          <MarketHeader />
          <main id="content" className="flex-1 pt-4 pb-14 md:pt-6">
            {children}
          </main>
          <MarketFooter />
        </Frame>
      </MarketProvider>
    </ClerkArea>
  );
}
