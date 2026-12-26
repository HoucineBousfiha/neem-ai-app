import type { Metadata } from "next";
import Link from "next/link";

import { BlogCta } from "@/components/blog/blog-cta";
import { JsonLd } from "@/components/blog/json-ld";
import { PostCard } from "@/components/blog/post-card";
import { Footer } from "@/components/footer";
import { Backdrop } from "@/components/landing/parts";
import { Navbar } from "@/components/navbar";
import { categories, postsIn, summarize } from "@/lib/blog";
import type { CategoryId } from "@/lib/blog";
import { fmt, getDict, LOCALES, localeHref, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";
import { images } from "@/lib/imagekit";
import { site } from "@/lib/site";

export function topicMetadata(locale: Locale, category: CategoryId): Metadata {
  const t = getDict(locale).blog;
  const topic = t.categories[category];
  const available = LOCALES.filter((l) => postsIn(l, category).length > 0);
  return pageMetadata(
    locale,
    `/blog/topic/${category}`,
    { title: fmt(t.topicMetaTitle, { topic: topic.label }), description: topic.description },
    available,
  );
}

/** A topic hub: every guide in one category, with links to the other topics. */
export function BlogTopicPage({ locale, category }: { locale: Locale; category: CategoryId }) {
  const t = getDict(locale).blog;
  const topic = t.categories[category];
  const list = postsIn(locale, category).map(summarize);
  const link = (path: string) => localeHref(locale, path);
  const url = `${site.url}${link(`/blog/topic/${category}`)}`;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "CollectionPage",
              name: fmt(t.topicMetaTitle, { topic: topic.label }),
              description: topic.description,
              url,
              inLanguage: locale,
              mainEntity: {
                "@type": "ItemList",
                itemListElement: list.map((p, i) => ({
                  "@type": "ListItem",
                  position: i + 1,
                  url: `${site.url}${link(`/blog/${p.slug}`)}`,
                  name: p.title,
                })),
              },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: t.home, item: `${site.url}${link("/")}` },
                { "@type": "ListItem", position: 2, name: t.title, item: `${site.url}${link("/blog")}` },
                { "@type": "ListItem", position: 3, name: topic.label, item: url },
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
            <nav aria-label={t.breadcrumb}>
              <ol className="flex items-center gap-1.5 text-[13px] text-foreground-muted">
                <li>
                  <Link href={link("/blog")} className="transition-colors hover:text-heading">
                    {t.blog}
                  </Link>
                </li>
                <li aria-hidden="true" className="text-foreground-subtle">
                  /
                </li>
                <li aria-current="page" className="font-medium text-mark">
                  {topic.label}
                </li>
              </ol>
            </nav>
            <h1 className="mt-4 font-display text-[42px] leading-[1.06] font-semibold tracking-[-0.02em] text-heading sm:text-[58px]">
              {topic.label}
            </h1>
            <p className="mt-5 max-w-[640px] text-[16.5px] leading-relaxed text-foreground-muted">{topic.description}</p>
            <p className="mt-6 text-[13px] font-medium text-foreground-subtle">{fmt(t.guides, { n: list.length })}</p>
          </div>
        </header>

        <section aria-label={fmt(t.topicArticles, { topic: topic.label })} className="mx-auto max-w-[1180px] px-6">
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
            {t.otherTopics}
          </h2>
          <ul className="mt-5 flex flex-wrap gap-2.5">
            {categories
              .filter((c) => c.id !== category && postsIn(locale, c.id).length > 0)
              .map((c) => (
                <li key={c.id}>
                  <Link
                    href={link(`/blog/topic/${c.id}`)}
                    className="glass-lite inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium text-heading">
                    {t.categories[c.id].label}
                    <span className="text-[11.5px] text-foreground-subtle">{postsIn(locale, c.id).length}</span>
                  </Link>
                </li>
              ))}
            <li>
              <Link href={link("/blog")} className="btn-primary inline-flex items-center rounded-full px-4 py-2 text-[13.5px] font-semibold">
                {t.allArticles}
              </Link>
            </li>
          </ul>
        </nav>

        <div className="mx-auto max-w-[1180px] px-6 py-24">
          <BlogCta locale={locale} />
        </div>
      </main>
      <Footer />
    </>
  );
}
