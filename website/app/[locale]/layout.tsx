import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RootDocument } from "@/components/root-document";
import { isLocale, PREFIXED } from "@/lib/i18n";
import { rootMetadata } from "@/lib/i18n/metadata";

export { viewport } from "@/lib/i18n/metadata";

export const dynamicParams = false;

export function generateStaticParams() {
  return PREFIXED.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? rootMetadata(locale) : {};
}

/** French and Arabic pages, under /fr and /ar. */
export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <RootDocument locale={locale}>{children}</RootDocument>;
}
