import { AddProduct } from "@/components/seller/add-product";
import { sellerMetadata } from "@/components/seller/seller-page";

export const generateMetadata = () => sellerMetadata("en", "products");

export default function SellerProductsAddPage() {
  return <AddProduct />;
}
