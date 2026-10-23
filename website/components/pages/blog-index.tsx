import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { BlogCta } from "@/components/blog/blog-cta";
import { BlogExplorer } from "@/components/blog/blog-explorer";
import { JsonLd } from "@/components/blog/json-ld";
import { Footer } from "@/components/footer";
import { ArrowRightIcon } from "@/components/icons";
import { Backdrop } from "@/components/landing/parts";
import { Reveal, WordReveal } from "@/components/motion";
import { Navbar } from "@/components/navbar";
import { categories, postsFor, postsIn, summarize } from "@/lib/blog";
import { fmt, getDict, localeHref, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";
import { images } from "@/lib/imagekit";
import { site } from "@/lib/site";

export function blogMetadata(locale: Locale): Metadata {
  const t = getDict(locale).blog;
  return pageMetadata(locale, "/blog", {
    title: t.metaTitle,
    description: t.description,
    // The RSS feed lists the English articles.
    alternates: { types: { "application/rss+xml": "/blog/rss.xml" } },
    openGraph: { title: `${t.title} · Neem` },
  });
}

export function BlogIndexPage({ locale }: { locale: Locale }) {
  const t = getDict(locale).blog;
  const posts = postsFor(locale);
  const summaries = posts.map(summarize);
  const url = (path: string) => `${site.url}${localeHref(locale, path)}`;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Blog",
          name: t.title,
          description: t.description,
          url: url("/blog"),
          inLanguage: locale,
          publisher: { "@type": "Organization", name: "Neem", url: site.url },
          blogPost: posts.map((p) => ({
            "@type": "BlogPosting",
            headline: p.title,
            url: url(`/blog/${p.slug}`),
            datePublished: p.published,
          })),
        }}
      />
      <Navbar />
      <main>
        <header className="relative overflow-hidden">
          <Backdrop src={images.heroBackdrop} preload imageClassName="object-cover object-[80%_40%] opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/30" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas" />
          <div className="relative mx-auto max-w-[1180px] px-6 pt-36 pb-12 sm:pt-44 sm:pb-16">
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tagline uppercase">{t.title}</p>
            <h1 className="mt-4 max-w-[760px] font-display text-[42px] leading-[1.06] font-semibold tracking-[-0.02em] text-heading sm:text-[58px]">
              <WordReveal text={t.headline} play />
            </h1>
            <Reveal delay={0.35}>
              <p className="mt-5 max-w-[620px] text-[16.5px] leading-relaxed text-foreground-muted">{t.intro}</p>
            </Reveal>
          </div>
        </header>

        <section aria-label={t.articles} className="mx-auto max-w-[1180px] px-6">
          <BlogExplorer posts={summaries} />
        </section>

        {/* Topic hubs */}
        <section aria-labelledby="topics" className="mx-auto max-w-[1180px] px-6 pt-24">
          <h2 id="topics" className="font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.015em] text-heading sm:text-[40px]">
            {t.topicsTitle}
          </h2>
          <p className="mt-3 max-w-[560px] text-[15px] leading-relaxed text-foreground-muted">{t.topicsIntro}</p>
          <ul className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories
              .filter((c) => postsIn(locale, c.id).length > 0)
              .map((c) => (
              <li key={c.id}>
                <Link
                  href={localeHref(locale, `/blog/topic/${c.id}`)}
                  className="group relative flex h-full min-h-[200px] flex-col justify-end overflow-hidden rounded-[26px] p-6">
                  <Image src={c.cover} alt="" fill sizes="(min-width: 1024px) 380px, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.05]" />
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0A2015]/90 via-[#0A2015]/45 to-[#0A2015]/5" />
                  <span className="relative">
                    <span className="block font-display text-[24px] font-semibold text-white">{t.categories[c.id].label}</span>
                    <span className="mt-1 block text-[13.5px] leading-snug text-white/80">{t.categories[c.id].short}</span>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                      {fmt(t.guides, { n: postsIn(locale, c.id).length })} <ArrowRightIcon size={14} className="transition-transform group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1" />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mx-auto max-w-[1180px] px-6 py-24">
          <BlogCta locale={locale} />
          <p className="mt-6 text-center text-[12.5px] leading-relaxed text-foreground-subtle">{t.disclaimer}</p>
        </div>
      </main>
      <Footer />
    </>
  );
}
