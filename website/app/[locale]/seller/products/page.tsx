import { Suspense } from "react";

import { SellerProducts } from "@/components/seller/products";
import { sellerMetadata } from "@/components/seller/seller-page";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "products") : {};
}

export default function SellerProductsPage() {
  // The filter and the open product live in the address: read in the browser.
  return (
    <Suspense>
      <SellerProducts />
    </Suspense>
  );
}
