import { sellerMetadata } from "@/components/seller/seller-page";
import { SellerShop } from "@/components/seller/shop";

export const generateMetadata = () => sellerMetadata("en", "shop");

export default function SellerShopPage() {
  return <SellerShop />;
}
