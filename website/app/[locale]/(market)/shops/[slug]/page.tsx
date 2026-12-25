import { shopMetadata, ShopPage } from "@/components/market/shop";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale; slug: string }> };

export const generateMetadata = async ({ params }: Props) => {
  const { locale, slug } = await params;
  return shopMetadata(locale, slug);
};

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  return <ShopPage locale={locale} slug={slug} />;
}
