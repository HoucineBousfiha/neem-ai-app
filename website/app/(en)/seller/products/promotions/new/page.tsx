import { NewPromotion } from "@/components/seller/promotions";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "promotions");

export default function SellerNewPromotionPage() {
  return <NewPromotion />;
}
