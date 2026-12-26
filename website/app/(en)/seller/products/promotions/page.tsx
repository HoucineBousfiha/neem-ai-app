import { SellerPromotions } from "@/components/seller/promotions";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "promotions");

export default function SellerPromotionsPage() {
  return <SellerPromotions />;
}
