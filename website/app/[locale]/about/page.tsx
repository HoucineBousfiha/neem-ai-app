import type { Metadata } from "next";

import { AboutPage } from "@/components/pages/about";
import { getDict, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = getDict(locale).about;
  return pageMetadata(locale, "/about", { title: t.metaTitle, description: t.metaDescription });
}

export default async function Page({ params }: Props) {
  return <AboutPage locale={(await params).locale as Locale} />;
}
