import { Suspense } from "react";

import { SellerSales } from "@/components/seller/sales";
import { sellerMetadata } from "@/components/seller/seller-page";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "sales") : {};
}

export default function SellerSalesPage() {
  // The period lives in the address: read in the browser.
  return (
    <Suspense>
      <SellerSales />
    </Suspense>
  );
}
