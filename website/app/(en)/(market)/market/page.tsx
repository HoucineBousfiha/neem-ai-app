import { MarketHome } from "@/components/market/home";
import { marketMetadata } from "@/components/market/metadata";

export const generateMetadata = () => marketMetadata("en", "/market");

export default function Page() {
  return <MarketHome locale="en" />;
}
