import { exploreMetadata, ExplorePage, type SearchParams } from "@/components/market/explore";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale }>; searchParams: SearchParams };

export const generateMetadata = async ({ params, searchParams }: Props) => exploreMetadata((await params).locale, searchParams);

export default async function Page({ params, searchParams }: Props) {
  return <ExplorePage locale={(await params).locale} searchParams={searchParams} />;
}
