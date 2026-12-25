import { SellerOverview } from "@/components/seller/overview";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "overview");

export default function SellerHome() {
  return <SellerOverview />;
}
