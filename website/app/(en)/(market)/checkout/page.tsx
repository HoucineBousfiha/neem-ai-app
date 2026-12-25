import { CheckoutPage } from "@/components/market/checkout";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";

export const generateMetadata = () => privateMetadata("en", "checkout");

export default function Page() {
  return (
    <div className={PAGE}>
      <CheckoutPage />
    </div>
  );
}
