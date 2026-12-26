import { privateMetadata } from "@/components/market/metadata";
import { SimulationPage } from "@/components/market/skin/simulation-view";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "simulate");

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SimulationPage id={(await params).id} />;
}
