import { CartPage } from "@/components/market/cart";
import { MoreProducts } from "@/components/market/more-products";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "cart");

export default function Page() {
  return (
    <div className={PAGE}>
      <CartPage more={<MoreProducts />} />
    </div>
  );
}
