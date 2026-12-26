import { BulkUpload } from "@/components/seller/bulk-upload";
import { sellerMetadata } from "@/components/seller/seller-page";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "products") : {};
}

export default function SellerProductsImportPage() {
  return <BulkUpload />;
}
