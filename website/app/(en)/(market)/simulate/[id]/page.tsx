import { privateMetadata } from "@/components/market/metadata";
import { SimulationPage } from "@/components/market/skin/simulation-view";

export const generateMetadata = () => privateMetadata("en", "simulate");

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SimulationPage id={(await params).id} />;
}
