import { privateMetadata } from "@/components/market/metadata";
import { MyDataPage } from "@/components/market/my-data";
import { PAGE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale }> };

export const generateMetadata = async ({ params }: Props) => privateMetadata((await params).locale, "dataTitle");

export default function Page() {
  return (
    <div className={PAGE}>
      <MyDataPage />
    </div>
  );
}
