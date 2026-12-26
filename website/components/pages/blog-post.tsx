import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { BlogCta } from "@/components/blog/blog-cta";
import { JsonLd } from "@/components/blog/json-ld";
import { PostCard } from "@/components/blog/post-card";
import { Footer } from "@/components/footer";
import { ArrowRightIcon, CheckIcon, ChevronDownIcon, ClockIcon, ScanIcon } from "@/components/icons";
import { TableOfContents } from "@/components/legal/toc";
import { Navbar } from "@/components/navbar";
import { getPost, headings, type Post, readingMinutes, relatedPosts, summarize } from "@/lib/blog";
import { Markdown } from "@/lib/blog/markdown";
import { fmt, formatDate, getDict, LOCALES, localeHref, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";
import { IMAGEKIT_ENDPOINT } from "@/lib/imagekit";
import { site } from "@/lib/site";

/** A 1200×630 social card cut from the cover by ImageKit (JPEG for the widest support). */
export const ogImage = (src: string) => `${IMAGEKIT_ENDPOINT}/${src}?tr=w-1200,h-630,q-80,f-jpg`;

/** An article's metadata; hreflang lists only the languages it is translated into. */
export function postMetadata(locale: Locale, post: Post): Metadata {
  const t = getDict(locale).blog;
  const path = `/blog/${post.slug}`;
  const available = LOCALES.filter((l) => getPost(l, post.slug));
  return pageMetadata(
    locale,
    path,
    {
      title: { absolute: `${post.seoTitle ?? post.title} · Neem` },
      description: post.description,
      keywords: post.tags,
      authors: [{ name: t.author, url: localeHref(locale, "/about") }],
      openGraph: {
        type: "article",
        title: post.title,
        description: post.description,
        publishedTime: post.published,
        modifiedTime: post.updated ?? post.published,
        section: t.categories[post.category].label,
        tags: post.tags,
        images: [{ url: ogImage(post.cover.src), width: 1200, height: 630, alt: post.cover.alt }],
      },
      twitter: {
        card: "summary_large_image",
        title: post.title,
        description: post.description,
        images: [ogImage(post.cover.src)],
      },
    },
    available,
  );
}

/** An article, in its language (the post is already the translation for French and Arabic). */
export function BlogPostPage({ locale, post }: { locale: Locale; post: Post }) {
  const t = getDict(locale).blog;
  const link = (path: string) => localeHref(locale, path);
  const topic = t.categories[post.category];
  const minutes = readingMinutes(post);
  const toc = [...headings(post.body), { id: "faq", title: t.faq }];
  const related = relatedPosts(locale, post).map(summarize);
  const url = `${site.url}${link(`/blog/${post.slug}`)}`;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BlogPosting",
              headline: post.title,
              description: post.description,
              image: ogImage(post.cover.src),
              datePublished: post.published,
              dateModified: post.updated ?? post.published,
              author: { "@type": "Organization", name: t.author, url: `${site.url}${link("/about")}` },
              publisher: {
                "@type": "Organization",
                name: "Neem",
                url: site.url,
                logo: { "@type": "ImageObject", url: `${IMAGEKIT_ENDPOINT}/neem/brand/neem-symbol-light-v2.png` },
              },
              mainEntityOfPage: { "@type": "WebPage", "@id": url },
              articleSection: topic.label,
              keywords: post.tags.join(", "),
              inLanguage: locale,
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: t.home, item: `${site.url}${link("/")}` },
                { "@type": "ListItem", position: 2, name: t.title, item: `${site.url}${link("/blog")}` },
                { "@type": "ListItem", position: 3, name: topic.label, item: `${site.url}${link(`/blog/topic/${post.category}`)}` },
                { "@type": "ListItem", position: 4, name: post.title, item: url },
              ],
            },
            {
              "@type": "FAQPage",
              mainEntity: post.faq.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            },
          ],
        }}
      />
      <Navbar />
      <main>
        <header className="relative mx-auto max-w-[1180px] px-6 pt-32 sm:pt-40">
          <nav aria-label={t.breadcrumb}>
            <ol className="flex flex-wrap items-center gap-1.5 text-[13px] text-foreground-muted">
              <li>
                <Link href={link("/blog")} className="transition-colors hover:text-heading">
                  {t.blog}
                </Link>
              </li>
              <li aria-hidden="true" className="text-foreground-subtle">
                /
              </li>
              <li>
                <Link href={link(`/blog/topic/${post.category}`)} className="font-medium text-mark transition-colors hover:text-heading">
                  {topic.label}
                </Link>
              </li>
            </ol>
          </nav>
          <h1 className="mt-5 max-w-[880px] font-display text-[36px] leading-[1.1] font-semibold tracking-[-0.02em] text-heading sm:text-[52px]">
            {post.title}
          </h1>
          <p className="mt-5 max-w-[720px] text-[17px] leading-relaxed text-foreground-muted">{post.description}</p>
          <div className="mt-7 flex flex-wrap items-center gap-2.5 text-[12.5px]">
            <span className="glass-lite rounded-full px-3.5 py-1.5 font-medium text-heading">{fmt(t.by, { name: t.author })}</span>
            <span className="glass-lite rounded-full px-3.5 py-1.5 text-foreground-muted">
              <time dateTime={post.published}>{formatDate(locale, post.published)}</time>
            </span>
            <span className="glass-lite flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-foreground-muted">
              <ClockIcon size={14} /> {fmt(t.minRead, { n: minutes })}
            </span>
          </div>
        </header>

        <figure className="mx-auto mt-10 max-w-[1180px] px-6">
          <div className="relative aspect-[16/10] overflow-hidden rounded-[30px] bg-surface-muted ring-1 ring-line sm:aspect-[21/9]">
            <Image
              src={post.cover.src}
              alt={post.cover.alt}
              fill
              preload
              sizes="(min-width: 1180px) 1140px, 100vw"
              className="object-cover"
              style={{ objectPosition: post.cover.position }}
            />
          </div>
        </figure>

        <div className="mx-auto grid max-w-[1180px] gap-10 px-6 pt-12 lg:grid-cols-[minmax(0,1fr)_290px] lg:gap-16">
          {/* Contents: collapsible above the article on phones, a sticky rail beside it on desktop. */}
          <aside className="lg:order-2">
            <div className="space-y-5 lg:sticky lg:top-28">
              <TableOfContents items={toc} />
              <div className="glass glass-sheen hidden rounded-[24px] p-5 lg:block">
                <span className="glass-lite flex size-10 items-center justify-center rounded-full text-mark">
                  <ScanIcon size={18} />
                </span>
                <p className="mt-4 font-display text-[19px] leading-snug font-semibold text-heading">{t.sideTitle}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-foreground-muted">{t.sideBody}</p>
                <Link
                  href={link("/#download")}
                  className="btn-primary mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold">
                  {t.getNeem} <ArrowRightIcon size={14} className="rtl:-scale-x-100" />
                </Link>
              </div>
            </div>
          </aside>

          <article className="min-w-0 lg:order-1">
            <section aria-labelledby="takeaways" className="rounded-[26px] border border-line bg-surface/70 p-6 sm:p-7 dark:bg-surface/50">
              <h2 id="takeaways" className="text-[12px] font-semibold tracking-[0.14em] text-tagline uppercase">
                {t.inShort}
              </h2>
              <ul className="mt-4 space-y-3">
                {post.takeaways.map((t) => (
                  <li key={t} className="flex gap-3 text-[15px] leading-relaxed text-foreground">
                    <CheckIcon size={18} className="mt-1 shrink-0 text-mark" />
                    {t}
                  </li>
                ))}
              </ul>
            </section>

            <div className="mt-12 max-w-[720px]">
              <Markdown body={post.body} locale={locale} />

              <section aria-labelledby="faq" className="mt-16">
                <h2
                  id="faq"
                  className="scroll-mt-28 font-display text-[28px] leading-tight font-semibold tracking-[-0.015em] text-heading sm:text-[32px]">
                  {t.faq}
                </h2>
                <div className="mt-6 divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface/70 dark:bg-surface/50">
                  {post.faq.map((f) => (
                    <details key={f.q} className="group px-6">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[15.5px] font-semibold text-heading [&::-webkit-details-marker]:hidden">
                        {f.q}
                        <ChevronDownIcon size={18} className="shrink-0 text-mark transition-transform duration-300 group-open:rotate-180" />
                      </summary>
                      <p className="pb-5 text-[15px] leading-relaxed text-foreground-muted">{f.a}</p>
                    </details>
                  ))}
                </div>
              </section>

              <p className="mt-10 rounded-[20px] border border-line px-5 py-4 text-[13px] leading-relaxed text-foreground-subtle">
                {t.articleDisclaimer}
              </p>

              <ul aria-label={t.tags} className="mt-8 flex flex-wrap gap-2">
                {post.tags.map((tag) => (
                  <li key={tag}>
                    <Link
                      href={`${link("/blog")}?q=${encodeURIComponent(tag)}`}
                      className="glass-lite inline-block rounded-full px-3 py-1.5 text-[12.5px] text-foreground-muted transition-colors hover:text-heading">
                      #{tag}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>

        <section aria-labelledby="related" className="mx-auto max-w-[1180px] px-6 pt-24">
          <div className="flex items-end justify-between gap-4">
            <h2 id="related" className="font-display text-[28px] leading-tight font-semibold text-heading sm:text-[34px]">
              {t.keepReading}
            </h2>
            <Link
              href={link(`/blog/topic/${post.category}`)}
              className="flex items-center gap-1.5 text-[13.5px] font-semibold text-mark transition-colors hover:text-heading">
              {fmt(t.moreIn, { topic: topic.label })} <ArrowRightIcon size={15} className="rtl:-scale-x-100" />
            </Link>
          </div>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <li key={p.slug}>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
        </section>

        <div className="mx-auto max-w-[1180px] px-6 py-24">
          <BlogCta locale={locale} />
        </div>
      </main>
      <Footer />
    </>
  );
}
