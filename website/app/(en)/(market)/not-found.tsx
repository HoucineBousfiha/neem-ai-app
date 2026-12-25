import { MoreProducts } from "@/components/market/more-products";
import { MarketNotFound } from "@/components/market/not-found";

export default function NotFound() {
  return <MarketNotFound more={<MoreProducts />} />;
}
