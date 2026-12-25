import { OrdersPage } from "@/components/market/orders";
import { MoreProducts } from "@/components/market/more-products";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "orders");

export default function Page() {
  return (
    <div className={PAGE}>
      <OrdersPage more={<MoreProducts />} />
    </div>
  );
}
