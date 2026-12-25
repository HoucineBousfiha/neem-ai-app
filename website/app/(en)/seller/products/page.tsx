import { Suspense } from "react";

import { SellerProducts } from "@/components/seller/products";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "products");

export default function SellerProductsPage() {
  // The filter and the open product live in the address: read in the browser.
  return (
    <Suspense>
      <SellerProducts />
    </Suspense>
  );
}
