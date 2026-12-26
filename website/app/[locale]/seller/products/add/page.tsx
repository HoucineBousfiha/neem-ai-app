import { Suspense } from "react";

import { AddProduct } from "@/components/seller/add-product";
import { sellerMetadata } from "@/components/seller/seller-page";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "products") : {};
}

export default function SellerProductsAddPage() {
  return (
    <Suspense>
      <AddProduct />
    </Suspense>
  );
}
