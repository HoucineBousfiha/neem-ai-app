import { sellerMetadata } from "@/components/seller/seller-page";
import { SellerShop } from "@/components/seller/shop";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "shop") : {};
}

export default function SellerShopPage() {
  return <SellerShop />;
}
