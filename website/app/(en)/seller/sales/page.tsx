import { Suspense } from "react";

import { SellerSales } from "@/components/seller/sales";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "sales");

export default function SellerSalesPage() {
  // The period lives in the address: read in the browser.
  return (
    <Suspense>
      <SellerSales />
    </Suspense>
  );
}
