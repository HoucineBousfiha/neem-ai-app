import { NotificationsPage } from "@/components/market/account/notifications";
import { privateMetadata } from "@/components/market/metadata";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "notifications");

export default function Page() {
  return <NotificationsPage />;
}
