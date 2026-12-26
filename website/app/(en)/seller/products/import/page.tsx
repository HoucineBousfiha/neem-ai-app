import { BulkUpload } from "@/components/seller/bulk-upload";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "products");

export default function SellerProductsImportPage() {
  return <BulkUpload />;
}
