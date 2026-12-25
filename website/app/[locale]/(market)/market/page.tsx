import { MarketHome } from "@/components/market/home";
import { marketMetadata } from "@/components/market/metadata";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale }> };

export const generateMetadata = async ({ params }: Props) => marketMetadata((await params).locale, "/market");

export default async function Page({ params }: Props) {
  return <MarketHome locale={(await params).locale} />;
}
