import { notFound } from "next/navigation";

import { MarketArea } from "@/components/market/market-area";
import { isLocale } from "@/lib/i18n";

// Priced for the visitor's city, so every page is made on request.
export const dynamic = "force-dynamic";

export default async function MarketLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <MarketArea locale={locale}>{children}</MarketArea>;
}
