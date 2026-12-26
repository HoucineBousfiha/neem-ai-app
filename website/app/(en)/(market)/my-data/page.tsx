import { privateMetadata } from "@/components/market/metadata";
import { MyDataPage } from "@/components/market/my-data";
import { PAGE } from "@/components/market/parts";

export const generateMetadata = () => privateMetadata("en", "dataTitle");

export default function Page() {
  return (
    <div className={PAGE}>
      <MyDataPage />
    </div>
  );
}
