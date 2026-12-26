import { SettingsPage } from "@/components/market/account/settings";
import { privateMetadata } from "@/components/market/metadata";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "settings");

export default function Page() {
  return <SettingsPage />;
}
