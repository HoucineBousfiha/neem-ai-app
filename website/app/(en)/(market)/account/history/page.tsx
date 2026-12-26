import { HistoryPage } from "@/components/market/account/history";
import { privateMetadata } from "@/components/market/metadata";

export const generateMetadata = () => privateMetadata("en", "history");

export default function Page() {
  return <HistoryPage />;
}
