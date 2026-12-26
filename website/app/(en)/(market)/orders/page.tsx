import { Suspense } from "react";

import { AccountArea } from "@/components/market/account/account-area";
import { OrdersPage } from "@/components/market/orders";
import { MoreProducts } from "@/components/market/more-products";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";

export const generateMetadata = () => privateMetadata("en", "orders");

export default function Page() {
  return (
    <AccountArea locale="en">
      <div className={PAGE}>
        <Suspense>
          <OrdersPage more={<MoreProducts />} />
        </Suspense>
      </div>
    </AccountArea>
  );
}
