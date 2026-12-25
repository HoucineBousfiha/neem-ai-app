import { OrdersPage } from "@/components/market/orders";
import { MoreProducts } from "@/components/market/more-products";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";

export const generateMetadata = () => privateMetadata("en", "orders");

export default function Page() {
  return (
    <div className={PAGE}>
      <OrdersPage more={<MoreProducts />} />
    </div>
  );
}
