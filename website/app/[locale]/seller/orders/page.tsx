import { Suspense } from "react";

import { SellerOrders } from "@/components/seller/orders";
import { sellerMetadata } from "@/components/seller/seller-page";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "orders") : {};
}

export default function SellerOrdersPage() {
  // The tab and the open order live in the address: read in the browser.
  return (
    <Suspense>
      <SellerOrders />
    </Suspense>
  );
}
