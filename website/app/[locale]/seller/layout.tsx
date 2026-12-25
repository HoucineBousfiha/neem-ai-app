import { notFound } from "next/navigation";

import { SellerArea } from "@/components/seller/seller-page";
import { isLocale } from "@/lib/i18n";

export default async function SellerLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <SellerArea locale={locale}>{children}</SellerArea>;
}
