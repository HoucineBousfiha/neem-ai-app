import { OrderPage } from "@/components/market/order";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale; ref: string }> };

export const generateMetadata = async ({ params }: Props) => privateMetadata((await params).locale, "orders");

export default async function Page({ params }: Props) {
  const { ref } = await params;
  return (
    <div className={PAGE}>
      <OrderPage reference={ref} />
    </div>
  );
}
