import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlogTopicPage, topicMetadata } from "@/components/pages/blog-topic";
import { categories, type CategoryId } from "@/lib/blog";

export const dynamicParams = false;

export function generateStaticParams() {
  return categories.map((c) => ({ category: c.id }));
}

const isCategory = (id: string): id is CategoryId => categories.some((c) => c.id === id);

export async function generateMetadata({ params }: PageProps<"/blog/topic/[category]">): Promise<Metadata> {
  const { category } = await params;
  return isCategory(category) ? topicMetadata("en", category) : {};
}

export default async function Page({ params }: PageProps<"/blog/topic/[category]">) {
  const { category } = await params;
  if (!isCategory(category)) notFound();
  return <BlogTopicPage locale="en" category={category} />;
}
