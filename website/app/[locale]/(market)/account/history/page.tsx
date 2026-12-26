import { HistoryPage } from "@/components/market/account/history";
import { privateMetadata } from "@/components/market/metadata";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "history");

export default function Page() {
  return <HistoryPage />;
}
