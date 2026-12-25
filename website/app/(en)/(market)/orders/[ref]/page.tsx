import { OrderPage } from "@/components/market/order";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";

type Props = { params: Promise<{ ref: string }> };

export const generateMetadata = () => privateMetadata("en", "orders");

export default async function Page({ params }: Props) {
  const { ref } = await params;
  return (
    <div className={PAGE}>
      <OrderPage reference={ref} />
    </div>
  );
}
