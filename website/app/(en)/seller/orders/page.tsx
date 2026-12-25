import { Suspense } from "react";

import { SellerOrders } from "@/components/seller/orders";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "orders");

export default function SellerOrdersPage() {
  // The tab and the open order live in the address: read in the browser.
  return (
    <Suspense>
      <SellerOrders />
    </Suspense>
  );
}
