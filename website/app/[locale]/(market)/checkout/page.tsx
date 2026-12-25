import { CheckoutPage } from "@/components/market/checkout";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "checkout");

export default function Page() {
  return (
    <div className={PAGE}>
      <CheckoutPage />
    </div>
  );
}
