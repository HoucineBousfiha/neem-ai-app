import { shopMetadata, ShopPage } from "@/components/market/shop";

type Props = { params: Promise<{ slug: string }> };

export const generateMetadata = async ({ params }: Props) => shopMetadata("en", (await params).slug);

export default async function Page({ params }: Props) {
  return <ShopPage locale="en" slug={(await params).slug} />;
}
