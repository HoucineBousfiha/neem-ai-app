import { privateMetadata } from "@/components/market/metadata";
import { RoutinePage } from "@/components/market/skin/routine";

export const generateMetadata = () => privateMetadata("en", "routine");

export default function Page() {
  return <RoutinePage />;
}
