import { productMetadata, ProductPage } from "@/components/market/product";

type Props = { params: Promise<{ slug: string }> };

export const generateMetadata = async ({ params }: Props) => productMetadata("en", (await params).slug);

export default async function Page({ params }: Props) {
  return <ProductPage locale="en" slug={(await params).slug} />;
}
