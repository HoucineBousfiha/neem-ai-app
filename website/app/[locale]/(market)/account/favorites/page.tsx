import { FavoritesPage } from "@/components/market/account/favorites";
import { privateMetadata } from "@/components/market/metadata";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "favorites");

export default function Page() {
  return <FavoritesPage />;
}
