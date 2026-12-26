import { privateMetadata } from "@/components/market/metadata";
import { SimulateArea } from "@/components/market/skin/simulate-area";
import type { Locale } from "@/lib/i18n";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: Locale }> }) => privateMetadata((await params).locale, "simulate");

export default function Page() {
  return <SimulateArea />;
}
