import { JoinPage } from "@/components/market/join";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale; token: string }> };

export const generateMetadata = async ({ params }: Props) => privateMetadata((await params).locale, "join");

export default async function Page({ params }: Props) {
  const { token } = await params;
  return (
    <div className={PAGE}>
      <JoinPage token={token} />
    </div>
  );
}
