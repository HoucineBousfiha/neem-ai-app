import { Suspense } from "react";

import { AccountArea } from "@/components/market/account/account-area";
import { OrdersPage } from "@/components/market/orders";
import { MoreProducts } from "@/components/market/more-products";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "orders");

export default async function Page({ params }: { params: Promise<{ locale: Locale }> }) {
  return (
    <AccountArea locale={(await params).locale}>
      <div className={PAGE}>
        <Suspense>
          <OrdersPage more={<MoreProducts />} />
        </Suspense>
      </div>
    </AccountArea>
  );
}
