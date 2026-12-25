import { SellerArea } from "@/components/seller/seller-page";

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return <SellerArea locale="en">{children}</SellerArea>;
}
