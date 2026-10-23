import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlogPostPage, postMetadata } from "@/components/pages/blog-post";
import { getPost, postsFor } from "@/lib/blog";
import { type Locale, PREFIXED } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string; slug: string }> };

export const dynamicParams = false;

// Only the articles translated into the language.
export function generateStaticParams() {
  return PREFIXED.flatMap((locale) => postsFor(locale).map((p) => ({ locale, slug: p.slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = getPost(locale as Locale, slug);
  return post ? postMetadata(locale as Locale, post) : {};
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  const post = getPost(locale as Locale, slug);
  if (!post) notFound();
  return <BlogPostPage locale={locale as Locale} post={post} />;
}
