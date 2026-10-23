import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlogTopicPage, topicMetadata } from "@/components/pages/blog-topic";
import { categories, type CategoryId, postsIn } from "@/lib/blog";
import { type Locale, PREFIXED } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string; category: string }> };

export const dynamicParams = false;

// Only the topics that have articles in the language.
export function generateStaticParams() {
  return PREFIXED.flatMap((locale) =>
    categories.filter((c) => postsIn(locale, c.id).length > 0).map((c) => ({ locale, category: c.id })),
  );
}

const isCategory = (id: string): id is CategoryId => categories.some((c) => c.id === id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, category } = await params;
  return isCategory(category) ? topicMetadata(locale as Locale, category) : {};
}

export default async function Page({ params }: Props) {
  const { locale, category } = await params;
  if (!isCategory(category)) notFound();
  return <BlogTopicPage locale={locale as Locale} category={category} />;
}
