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
import { BLOG_DESCRIPTION, BLOG_TITLE, categories, posts, postsIn, summarize } from "@/lib/blog";
import { images } from "@/lib/imagekit";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Skincare Blog: Ingredients, Routines and AI Skincare Guides",
  description: BLOG_DESCRIPTION,
  alternates: { canonical: "/blog", types: { "application/rss+xml": "/blog/rss.xml" } },
  openGraph: {
    type: "website",
    title: `${BLOG_TITLE} · Neem`,
    description: BLOG_DESCRIPTION,
    url: "/blog",
  },
};

export default function BlogPage() {
  const summaries = posts.map(summarize);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Blog",
          name: BLOG_TITLE,
          description: BLOG_DESCRIPTION,
          url: `${site.url}/blog`,
          publisher: { "@type": "Organization", name: "Neem", url: site.url },
          blogPost: posts.map((p) => ({
            "@type": "BlogPosting",
            headline: p.title,
            url: `${site.url}/blog/${p.slug}`,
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
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tagline uppercase">{BLOG_TITLE}</p>
            <h1 className="mt-4 max-w-[760px] font-display text-[42px] leading-[1.06] font-semibold tracking-[-0.02em] text-heading sm:text-[58px]">
              <WordReveal text={"Skincare,\nclearly explained."} play />
            </h1>
            <Reveal delay={0.35}>
              <p className="mt-5 max-w-[620px] text-[16.5px] leading-relaxed text-foreground-muted">
                Evidence-based guides to ingredients, routines and skin concerns, and how AI can help you choose products with more
                confidence. Written to be useful, honest about the evidence, and free of hype.
              </p>
            </Reveal>
          </div>
        </header>

        <section aria-label="Articles" className="mx-auto max-w-[1180px] px-6">
          <BlogExplorer posts={summaries} />
        </section>

        {/* Topic hubs */}
        <section aria-labelledby="topics" className="mx-auto max-w-[1180px] px-6 pt-24">
          <h2 id="topics" className="font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.015em] text-heading sm:text-[40px]">
            Browse by topic
          </h2>
          <p className="mt-3 max-w-[560px] text-[15px] leading-relaxed text-foreground-muted">
            Every guide belongs to one of six topics. Start with the one closest to your question.
          </p>
          <ul className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/blog/topic/${c.id}`}
                  className="group relative flex h-full min-h-[200px] flex-col justify-end overflow-hidden rounded-[26px] p-6">
                  <Image src={c.cover} alt="" fill sizes="(min-width: 1024px) 380px, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.05]" />
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0A2015]/90 via-[#0A2015]/45 to-[#0A2015]/5" />
                  <span className="relative">
                    <span className="block font-display text-[24px] font-semibold text-white">{c.label}</span>
                    <span className="mt-1 block text-[13.5px] leading-snug text-white/80">{c.short}</span>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                      {postsIn(c.id).length} guides <ArrowRightIcon size={14} className="transition-transform group-hover:translate-x-1 rtl:-scale-x-100" />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mx-auto max-w-[1180px] px-6 py-24">
          <BlogCta />
          <p className="mt-6 text-center text-[12.5px] leading-relaxed text-foreground-subtle">
            Articles on this site are for general information and are not medical advice. For a skin condition, please see a dermatologist.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
