import { MarketArea } from "@/components/market/market-area";

export default function MarketLayout({ children }: { children: React.ReactNode }) {
  return <MarketArea locale="en">{children}</MarketArea>;
}
