import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BlogCta } from "@/components/blog/blog-cta";
import { JsonLd } from "@/components/blog/json-ld";
import { PostCard } from "@/components/blog/post-card";
import { Footer } from "@/components/footer";
import { Backdrop } from "@/components/landing/parts";
import { Navbar } from "@/components/navbar";
import { BLOG_TITLE, categories, postsIn, summarize } from "@/lib/blog";
import type { CategoryId } from "@/lib/blog";
import { images } from "@/lib/imagekit";
import { site } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return categories.map((c) => ({ category: c.id }));
}

const findCategory = (id: string) => categories.find((c) => c.id === id);

export async function generateMetadata({ params }: PageProps<"/blog/topic/[category]">): Promise<Metadata> {
  const category = findCategory((await params).category);
  if (!category) return {};
  return {
    title: `${category.label} Guides`,
    description: category.description,
    alternates: { canonical: `/blog/topic/${category.id}` },
    openGraph: { type: "website", title: `${category.label} Guides · Neem`, description: category.description, url: `/blog/topic/${category.id}` },
  };
}

/** A topic hub: every guide in one category, with links to the other topics. */
export default async function TopicPage({ params }: PageProps<"/blog/topic/[category]">) {
  const category = findCategory((await params).category);
  if (!category) notFound();
  const list = postsIn(category.id as CategoryId).map(summarize);
  const url = `${site.url}/blog/topic/${category.id}`;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "CollectionPage",
              name: `${category.label} Guides`,
              description: category.description,
              url,
              mainEntity: {
                "@type": "ItemList",
                itemListElement: list.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site.url}/blog/${p.slug}`, name: p.title })),
              },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: site.url },
                { "@type": "ListItem", position: 2, name: BLOG_TITLE, item: `${site.url}/blog` },
                { "@type": "ListItem", position: 3, name: category.label, item: url },
              ],
            },
          ],
        }}
      />
      <Navbar />
      <main>
        <header className="relative overflow-hidden">
          <Backdrop src={images.heroBackdrop} preload imageClassName="object-cover object-[80%_40%] opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/30" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas" />
          <div className="relative mx-auto max-w-[1180px] px-6 pt-36 pb-12 sm:pt-44 sm:pb-16">
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-1.5 text-[13px] text-foreground-muted">
                <li>
                  <Link href="/blog" className="transition-colors hover:text-heading">
                    Blog
                  </Link>
                </li>
                <li aria-hidden="true" className="text-foreground-subtle">
                  /
                </li>
                <li aria-current="page" className="font-medium text-mark">
                  {category.label}
                </li>
              </ol>
            </nav>
            <h1 className="mt-4 font-display text-[42px] leading-[1.06] font-semibold tracking-[-0.02em] text-heading sm:text-[58px]">
              {category.label}
            </h1>
            <p className="mt-5 max-w-[640px] text-[16.5px] leading-relaxed text-foreground-muted">{category.description}</p>
            <p className="mt-6 text-[13px] font-medium text-foreground-subtle">{list.length} guides</p>
          </div>
        </header>

        <section aria-label={`${category.label} articles`} className="mx-auto max-w-[1180px] px-6">
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((post, i) => (
              <li key={post.slug}>
                <PostCard post={post} priority={i < 3} />
              </li>
            ))}
          </ul>
        </section>

        <nav aria-labelledby="other-topics" className="mx-auto max-w-[1180px] px-6 pt-20">
          <h2 id="other-topics" className="font-display text-[26px] font-semibold text-heading">
            Other topics
          </h2>
          <ul className="mt-5 flex flex-wrap gap-2.5">
            {categories
              .filter((c) => c.id !== category.id)
              .map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/blog/topic/${c.id}`}
                    className="glass-lite inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium text-heading">
                    {c.label}
                    <span className="text-[11.5px] text-foreground-subtle">{postsIn(c.id).length}</span>
                  </Link>
                </li>
              ))}
            <li>
              <Link href="/blog" className="btn-primary inline-flex items-center rounded-full px-4 py-2 text-[13.5px] font-semibold">
                All articles
              </Link>
            </li>
          </ul>
        </nav>

        <div className="mx-auto max-w-[1180px] px-6 py-24">
          <BlogCta />
        </div>
      </main>
      <Footer />
    </>
  );
}
