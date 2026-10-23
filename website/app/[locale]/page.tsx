import type { Metadata } from "next";

import { HomePage } from "@/components/pages/home";
import { getDict, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  return pageMetadata(locale, "/", { title: { absolute: getDict(locale).meta.title } });
}

export default function Home() {
  return <HomePage />;
}
