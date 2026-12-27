import { privateMetadata } from "@/components/market/metadata";
import { TryArea } from "@/components/market/skin/try-area";

export const generateMetadata = () => privateMetadata("en", "tryTitle");

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <TryArea locale="en" slug={(await params).slug} />;
}
