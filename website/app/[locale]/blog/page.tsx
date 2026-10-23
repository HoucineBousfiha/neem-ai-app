import type { Metadata } from "next";

import { blogMetadata, BlogIndexPage } from "@/components/pages/blog-index";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return blogMetadata((await params).locale as Locale);
}

export default async function Page({ params }: Props) {
  return <BlogIndexPage locale={(await params).locale as Locale} />;
}
