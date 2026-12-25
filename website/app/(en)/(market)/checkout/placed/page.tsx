import { PlacedPage } from "@/components/market/placed";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";

export const generateMetadata = () => privateMetadata("en", "checkout");

export default function Page() {
  return (
    <div className={PAGE}>
      <PlacedPage />
    </div>
  );
}
