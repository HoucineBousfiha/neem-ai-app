"use client";

import Image from "next/image";
import Link from "next/link";

import { ArrowRightIcon, ClockIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";
import type { PostSummary } from "@/lib/blog/types";
import { fmt, formatDate } from "@/lib/i18n";

/** An article card: cover photo, topic, headline, dek and reading time. The whole card is the link. */
export function PostCard({ post, priority = false }: { post: PostSummary; priority?: boolean }) {
  const { locale, t, href } = useLocale();
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[26px] border border-line bg-surface/70 transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_28px_60px_-32px_var(--glass-shadow)] dark:bg-surface/50">
      <div className="relative aspect-[16/10] overflow-hidden bg-surface-muted">
        <Image
          src={post.cover.src}
          alt={post.cover.alt}
          fill
          preload={priority}
          sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          style={{ objectPosition: post.cover.position }}
        />
        <span className="glass-lite absolute start-4 top-4 rounded-full px-3 py-1 text-[11.5px] font-semibold text-heading">
          {t.blog.categories[post.category].label}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="font-display text-[21px] leading-[1.25] font-semibold text-heading">
          <Link href={href(`/blog/${post.slug}`)} className="after:absolute after:inset-0 focus-visible:outline-none">
            {post.title}
          </Link>
        </h3>
        <p className="mt-2.5 line-clamp-3 text-[14px] leading-relaxed text-foreground-muted">{post.description}</p>
        <div className="mt-auto flex items-center justify-between pt-5 text-[12.5px] text-foreground-subtle">
          <span className="flex items-center gap-1.5">
            <ClockIcon size={14} /> {fmt(t.blog.minRead, { n: post.readingMinutes })}
            <span aria-hidden="true">·</span>
            <time dateTime={post.published}>{formatDate(locale, post.published)}</time>
          </span>
          <ArrowRightIcon size={16} className="text-mark transition-transform duration-300 group-hover:translate-x-1 rtl:-scale-x-100" />
        </div>
      </div>
    </article>
  );
}

/** The lead story: a wide card with the photo beside the text. */
export function FeaturedPostCard({ post }: { post: PostSummary }) {
  const { t, href } = useLocale();
  return (
    <article className="group relative grid overflow-hidden rounded-[30px] border border-line bg-surface/70 md:grid-cols-[1.15fr_1fr] dark:bg-surface/50">
      <div className="relative aspect-[16/10] overflow-hidden bg-surface-muted md:aspect-auto md:min-h-[380px]">
        <Image
          src={post.cover.src}
          alt={post.cover.alt}
          fill
          preload
          sizes="(min-width: 768px) 620px, 100vw"
          className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          style={{ objectPosition: post.cover.position }}
        />
      </div>
      <div className="flex flex-col justify-center p-7 sm:p-10">
        <p className="flex flex-wrap items-center gap-2 text-[12px] font-semibold tracking-[0.14em] text-tagline uppercase">
          <span>{t.blog.featured}</span>
          <span aria-hidden="true" className="text-foreground-subtle">
            ·
          </span>
          <span>{t.blog.categories[post.category].label}</span>
        </p>
        <h2 className="mt-4 font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.015em] text-heading sm:text-[36px]">
          <Link href={href(`/blog/${post.slug}`)} className="after:absolute after:inset-0 focus-visible:outline-none">
            {post.title}
          </Link>
        </h2>
        <p className="mt-4 text-[15.5px] leading-relaxed text-foreground-muted">{post.description}</p>
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <span className="btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold">
            {t.blog.readGuide} <ArrowRightIcon size={15} className="rtl:-scale-x-100" />
          </span>
          <span className="flex items-center gap-1.5 text-[13px] text-foreground-subtle">
            <ClockIcon size={14} /> {fmt(t.blog.minRead, { n: post.readingMinutes })}
          </span>
        </div>
      </div>
    </article>
  );
}
