import { ProfilePage } from "@/components/market/account/profile";
import { privateMetadata } from "@/components/market/metadata";
import { MoreProducts } from "@/components/market/more-products";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "profile");

export default function Page() {
  return <ProfilePage more={<MoreProducts />} />;
}
