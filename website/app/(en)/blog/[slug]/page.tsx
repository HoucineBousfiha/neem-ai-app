import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlogPostPage, postMetadata } from "@/components/pages/blog-post";
import { getPost, postsFor } from "@/lib/blog";

export const dynamicParams = false;

export function generateStaticParams() {
  return postsFor("en").map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = getPost("en", (await params).slug);
  return post ? postMetadata("en", post) : {};
}

export default async function Page({ params }: PageProps<"/blog/[slug]">) {
  const post = getPost("en", (await params).slug);
  if (!post) notFound();
  return <BlogPostPage locale="en" post={post} />;
}
