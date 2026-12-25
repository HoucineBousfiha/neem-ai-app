import { productMetadata, ProductPage } from "@/components/market/product";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale; slug: string }> };

export const generateMetadata = async ({ params }: Props) => {
  const { locale, slug } = await params;
  return productMetadata(locale, slug);
};

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  return <ProductPage locale={locale} slug={slug} />;
}
