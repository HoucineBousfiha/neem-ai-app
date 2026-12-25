import { CartPage } from "@/components/market/cart";
import { MoreProducts } from "@/components/market/more-products";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";

export const generateMetadata = () => privateMetadata("en", "cart");

export default function Page() {
  return (
    <div className={PAGE}>
      <CartPage more={<MoreProducts />} />
    </div>
  );
}
