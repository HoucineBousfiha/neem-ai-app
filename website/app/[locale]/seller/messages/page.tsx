import { notFound } from "next/navigation";

import { SellerMessages } from "@/components/seller/messages";
import { sellerMetadata } from "@/components/seller/seller-page";
import { chatStrings } from "@/lib/chat/strings";
import { isLocale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  return isLocale(locale) ? sellerMetadata(locale, "messages") : {};
}

export default async function SellerMessagesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <SellerMessages strings={await chatStrings(locale)} />;
}
