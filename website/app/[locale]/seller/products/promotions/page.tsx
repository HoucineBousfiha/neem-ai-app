import { SellerPromotions } from "@/components/seller/promotions";
import { sellerMetadata } from "@/components/seller/seller-page";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "promotions") : {};
}

export default function SellerPromotionsPage() {
  return <SellerPromotions />;
}
