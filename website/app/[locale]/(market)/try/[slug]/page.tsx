import { privateMetadata } from "@/components/market/metadata";
import { TryArea } from "@/components/market/skin/try-area";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale; slug: string }> };

export const generateMetadata = async ({ params }: Props) => privateMetadata((await params).locale, "tryTitle");

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  return <TryArea locale={locale} slug={slug} />;
}
