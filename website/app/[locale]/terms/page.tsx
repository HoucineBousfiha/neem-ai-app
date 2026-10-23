import type { Metadata } from "next";

import { LegalPage } from "@/components/legal/legal-page";
import { doc as ar } from "@/content/legal/terms/ar";
import { doc as fr } from "@/content/legal/terms/fr";
import { pageMetadata } from "@/lib/i18n/metadata";

const DOCS = { fr, ar };

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = (await params).locale as keyof typeof DOCS;
  return pageMetadata(locale, "/terms", { title: DOCS[locale].metaTitle, description: DOCS[locale].metaDescription });
}

export default async function Page({ params }: Props) {
  const locale = (await params).locale as keyof typeof DOCS;
  return <LegalPage locale={locale} path="/terms" doc={DOCS[locale]} />;
}
