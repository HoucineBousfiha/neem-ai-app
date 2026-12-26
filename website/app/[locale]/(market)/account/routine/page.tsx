import { privateMetadata } from "@/components/market/metadata";
import { RoutinePage } from "@/components/market/skin/routine";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "routine");

export default function Page() {
  return <RoutinePage />;
}
