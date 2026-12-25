import { JoinPage } from "@/components/market/join";
import { privateMetadata } from "@/components/market/metadata";
import { PAGE } from "@/components/market/parts";

type Props = { params: Promise<{ token: string }> };

export const generateMetadata = () => privateMetadata("en", "join");

export default async function Page({ params }: Props) {
  const { token } = await params;
  return (
    <div className={PAGE}>
      <JoinPage token={token} />
    </div>
  );
}
