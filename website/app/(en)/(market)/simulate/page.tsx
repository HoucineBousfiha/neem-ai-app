import { privateMetadata } from "@/components/market/metadata";
import { SimulateArea } from "@/components/market/skin/simulate-area";

export const generateMetadata = () => privateMetadata("en", "simulate");

export default function Page() {
  return <SimulateArea />;
}
