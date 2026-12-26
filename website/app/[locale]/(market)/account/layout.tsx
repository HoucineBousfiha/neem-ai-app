import { AccountArea } from "@/components/market/account/account-area";
import type { Locale } from "@/lib/i18n";

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  return <AccountArea locale={(await params).locale as Locale}>{children}</AccountArea>;
}
